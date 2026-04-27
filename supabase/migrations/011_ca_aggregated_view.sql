-- =====================================================================
-- Migration 011 — Vue matérialisée agrégée pour le reporting
--
-- Objectif perf :
--   getAllCaData() faisait 10 requêtes paginées (PAGE_SIZE=1000) avec
--   des jointures PostgREST nested sur filieres/secteurs/familles_caisse.
--   Chaque round-trip coûte ~60-100ms → 600-1000ms de latence cold start.
--
--   Cette vue matérialisée pré-agrège les données dans le format attendu
--   par le type TypeScript CaRow (filiere/secteur/famille_caisse en codes
--   texte, pas en IDs). Le client pourra la lire en UNE requête sans
--   jointures côté PostgREST.
--
-- Granularité (annee, semaine, magasin, filiere, secteur, famille_caisse) :
--   identique à la clé unique de ca_data, préserve toutes les métriques
--   métier (Z-scores par secteur×famille notamment).
--   Volume identique (~10 000 lignes) mais payload ~60% plus léger.
--
-- Refresh : déclenché automatiquement à la fin de commit_ca_upload()
--   → la vue reste cohérente avec ca_data sans cron ni trigger.
--
-- Idempotente : CREATE OR REPLACE sur la fonction, IF NOT EXISTS sur la vue.
-- =====================================================================


-- ─── 1. MATERIALIZED VIEW v_ca_aggregated ────────────────────────────

DROP MATERIALIZED VIEW IF EXISTS public.v_ca_aggregated CASCADE;

CREATE MATERIALIZED VIEW public.v_ca_aggregated AS
SELECT
  cd.annee,
  cd.semaine,
  cd.date_debut,
  cd.magasin,
  f.code  AS filiere,
  s.code  AS secteur,
  fc.code AS famille_caisse,
  SUM(cd.ca)::numeric(14,2) AS ca
FROM public.ca_data cd
LEFT JOIN public.filieres         f  ON cd.filiere_id        = f.id
LEFT JOIN public.secteurs         s  ON cd.secteur_id        = s.id
LEFT JOIN public.familles_caisse  fc ON cd.famille_caisse_id = fc.id
GROUP BY
  cd.annee, cd.semaine, cd.date_debut, cd.magasin,
  f.code, s.code, fc.code
WITH NO DATA;  -- on peuple au REFRESH juste après

COMMENT ON MATERIALIZED VIEW public.v_ca_aggregated IS
  'Vue agrégée de ca_data au grain (annee, semaine, magasin, filiere, secteur, famille_caisse). Rafraîchie par commit_ca_upload() après chaque import. Source unique pour getAllCaData() côté application.';


-- ─── 2. Index ─────────────────────────────────────────────────────────
-- NB : on n'utilise PAS de UNIQUE INDEX car certaines lignes ont
-- secteur/famille NULL (magasins externes non catégorisés) et la sémantique
-- UNIQUE avec NULL dépend de la version Postgres. Comme on ne fera que
-- des REFRESH non-concurrents (sous lock exclusif court), on n'en a pas besoin.

CREATE INDEX IF NOT EXISTS idx_v_ca_agg_semaine
  ON public.v_ca_aggregated(annee, semaine);

CREATE INDEX IF NOT EXISTS idx_v_ca_agg_magasin
  ON public.v_ca_aggregated(magasin);


-- ─── 3. Droits ────────────────────────────────────────────────────────
-- getAllCaData() utilise le service_role client (bypass RLS) donc on ne
-- expose volontairement pas la vue aux rôles anon/authenticated.
REVOKE ALL ON public.v_ca_aggregated FROM anon, authenticated;
GRANT  SELECT ON public.v_ca_aggregated TO service_role;


-- ─── 4. Premier remplissage ───────────────────────────────────────────
REFRESH MATERIALIZED VIEW public.v_ca_aggregated;


-- =====================================================================
-- 5. Patch de commit_ca_upload() — ajoute REFRESH en fin de fonction
--
-- On CREATE OR REPLACE la fonction entière pour garder les modifs
-- atomiques avec la création de la vue (si la migration rollback,
-- tout part ensemble).
-- =====================================================================

CREATE OR REPLACE FUNCTION public.commit_ca_upload(
  p_annee    smallint,
  p_semaine  smallint,
  p_user_id  uuid,
  p_fichier  text,
  p_rows     jsonb
) RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_started_at       timestamptz := clock_timestamp();
  v_date_debut       date;
  v_date_fin         date;
  v_magasins         text[];
  v_familles_before  integer;
  v_familles_after   integer;
  v_rows_inserted    integer;
  v_upload_id        uuid;
  v_iso_str          text;
BEGIN
  -- Validation basique
  IF p_semaine < 1 OR p_semaine > 53 THEN
    RAISE EXCEPTION 'Semaine invalide : % (attendu 1..53)', p_semaine;
  END IF;
  IF jsonb_array_length(p_rows) = 0 THEN
    RAISE EXCEPTION 'p_rows vide : aucune ligne à importer';
  END IF;

  -- ─── Calcul des dates (norme ISO 8601, lundi = jour 1 de la semaine) ─
  v_iso_str := p_annee::text || '-W' || lpad(p_semaine::text, 2, '0') || '-1';
  v_date_debut := to_date(v_iso_str, 'IYYY-"W"IW-ID');
  v_date_fin   := v_date_debut + interval '6 days';

  -- ─── Liste des magasins concernés (pour DELETE ciblé) ────────────────
  SELECT array_agg(DISTINCT (r->>'magasin_nom'))
    INTO v_magasins
    FROM jsonb_array_elements(p_rows) AS r;

  -- ─── Compte des familles avant (pour savoir combien ont été créées) ──
  SELECT count(*) INTO v_familles_before FROM public.familles_caisse;

  -- ─── Auto-création des filières manquantes ──────────────────────────
  INSERT INTO public.filieres (code, libelle)
  SELECT DISTINCT (r->>'filiere')::text, (r->>'filiere')::text
    FROM jsonb_array_elements(p_rows) AS r
    WHERE (r->>'filiere') IS NOT NULL
  ON CONFLICT (code) DO NOTHING;

  -- ─── Auto-création des secteurs manquants ───────────────────────────
  INSERT INTO public.secteurs (filiere_id, code, libelle)
  SELECT DISTINCT f.id, (r->>'secteur')::text, (r->>'secteur')::text
    FROM jsonb_array_elements(p_rows) AS r
    JOIN public.filieres f ON f.code = (r->>'filiere')::text
    WHERE (r->>'secteur') IS NOT NULL
  ON CONFLICT (filiere_id, code) DO NOTHING;

  -- ─── Auto-création des familles manquantes (auto_created = true) ────
  INSERT INTO public.familles_caisse (secteur_id, code, libelle, auto_created)
  SELECT DISTINCT s.id, (r->>'famille')::text, (r->>'famille')::text, true
    FROM jsonb_array_elements(p_rows) AS r
    JOIN public.filieres f ON f.code = (r->>'filiere')::text
    JOIN public.secteurs s ON s.filiere_id = f.id AND s.code = (r->>'secteur')::text
    WHERE (r->>'famille') IS NOT NULL
  ON CONFLICT (secteur_id, code) DO NOTHING;

  SELECT count(*) INTO v_familles_after FROM public.familles_caisse;

  -- ─── DELETE des lignes existantes pour (annee, semaine, magasins) ───
  DELETE FROM public.ca_data
    WHERE annee = p_annee
      AND semaine = p_semaine
      AND magasin = ANY(v_magasins);

  -- ─── INSERT des nouvelles lignes avec résolution des IDs ────────────
  INSERT INTO public.ca_data (
    annee, semaine, date_debut, date_fin, magasin,
    filiere_id, secteur_id, famille_caisse_id, ca
  )
  SELECT
    p_annee,
    p_semaine,
    v_date_debut,
    v_date_fin,
    (r->>'magasin_nom')::text,
    f.id,
    s.id,
    fc.id,
    ((r->>'ca')::numeric)
  FROM jsonb_array_elements(p_rows) AS r
  JOIN public.filieres f  ON f.code  = (r->>'filiere')::text
  JOIN public.secteurs s  ON s.filiere_id = f.id AND s.code = (r->>'secteur')::text
  JOIN public.familles_caisse fc ON fc.secteur_id = s.id AND fc.code = (r->>'famille')::text;

  GET DIAGNOSTICS v_rows_inserted = ROW_COUNT;

  -- ─── Audit dans ca_uploads ───────────────────────────────────────────
  INSERT INTO public.ca_uploads (
    user_id, fichier, annee, semaine, date_debut, date_fin,
    nb_lignes, nb_magasins, nb_nouvelles_familles, statut
  ) VALUES (
    p_user_id, p_fichier, p_annee, p_semaine, v_date_debut, v_date_fin,
    v_rows_inserted, array_length(v_magasins, 1), (v_familles_after - v_familles_before), 'ok'
  )
  RETURNING id INTO v_upload_id;

  -- ─── [NOUVEAU] Refresh de la vue agrégée ────────────────────────────
  -- Lock ACCESS EXCLUSIVE ~1-2s sur v_ca_aggregated pendant le REFRESH.
  -- Acceptable car :
  --   - import = 1x/semaine, hors heures de pointe
  --   - la vue est lue par getAllCaData() qui subirait une attente max 2s
  --     au pire (lecture concurrente très improbable pendant un import).
  -- Si la fonction raise, tout est rollback (la vue garde l'état d'avant).
  REFRESH MATERIALIZED VIEW public.v_ca_aggregated;

  -- ─── Retour JSON ─────────────────────────────────────────────────────
  RETURN jsonb_build_object(
    'upload_id',         v_upload_id,
    'rows_inserted',     v_rows_inserted,
    'familles_created',  (v_familles_after - v_familles_before),
    'date_debut',        v_date_debut,
    'date_fin',          v_date_fin,
    'duration_ms',       extract(millisecond from clock_timestamp() - v_started_at)::integer
  );
END;
$$;

COMMENT ON FUNCTION public.commit_ca_upload IS
  'Import atomique d''un export UPERF hebdomadaire. Auto-crée filières/secteurs/familles manquantes, écrase les anciennes données de la semaine pour les magasins concernés, audit dans ca_uploads, PUIS refresh v_ca_aggregated pour que getAllCaData() voie les nouvelles données. Appelée via supabase.rpc() côté serveur.';

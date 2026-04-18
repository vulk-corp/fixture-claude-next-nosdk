-- =====================================================================
-- Migration 005 — Fonction atomique d'import hebdomadaire
--
-- Ajoute :
--   1. ca_data.date_fin            → date du dimanche (clôture de la semaine)
--   2. ca_uploads.date_fin         → idem sur l'audit
--   3. Fonction commit_ca_upload() → transaction atomique qui :
--        - auto-crée filières/secteurs/familles manquantes
--        - supprime les anciennes données (annee, semaine, magasins)
--        - insère les nouvelles données
--        - enregistre une ligne d'audit dans ca_uploads
--      Appelée via supabase.rpc('commit_ca_upload', ...) côté serveur.
--
-- Idempotente : peut être rejouée sans effet de bord.
-- =====================================================================


-- ─── 1. ca_data.date_fin ─────────────────────────────────────────────

ALTER TABLE public.ca_data
  ADD COLUMN IF NOT EXISTS date_fin date;

-- Backfill : date_fin = date_debut + 6 pour les lignes existantes
UPDATE public.ca_data
  SET date_fin = date_debut + interval '6 days'
  WHERE date_fin IS NULL;

ALTER TABLE public.ca_data
  ALTER COLUMN date_fin SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ca_data_date_range
  ON public.ca_data(date_debut, date_fin);

COMMENT ON COLUMN public.ca_data.date_fin IS
  'Date du dernier jour inclus de la semaine (= date_debut + 6j). Stockée pour faciliter l''affichage et les requêtes par plage.';


-- ─── 2. ca_uploads.date_fin ──────────────────────────────────────────

ALTER TABLE public.ca_uploads
  ADD COLUMN IF NOT EXISTS date_fin date;

-- Backfill pour les lignes d'audit existantes (si applicable)
UPDATE public.ca_uploads
  SET date_fin = date_debut + interval '6 days'
  WHERE date_fin IS NULL;

-- Pas de NOT NULL ici : on l'ajoutera quand on sera sûr que tous les clients écrivent bien la colonne.


-- ─── 3. Fonction atomique commit_ca_upload ───────────────────────────
--
-- Paramètres :
--   p_annee       : année (ex 2026)
--   p_semaine     : numéro de semaine ISO (1..53)
--   p_user_id     : uuid de l'uploader (lu sur profiles.id)
--   p_fichier     : nom du fichier Excel uploadé (pour audit)
--   p_rows        : jsonb array de { magasin_nom, filiere, secteur, famille, ca }
--                   magasin_nom = nom officiel en BDD (résolu côté TS depuis nom_uperf)
--                   filiere/secteur/famille = codes texte du fichier UPERF
--                   ca = numeric
--
-- Retour :
--   jsonb { upload_id, rows_inserted, familles_created, duration_ms, date_debut, date_fin }
--
-- Transaction : la fonction PL/pgSQL est atomique par nature (rollback complet si erreur).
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
  'Import atomique d''un export UPERF hebdomadaire. Auto-crée filières/secteurs/familles manquantes, écrase les anciennes données de la semaine pour les magasins concernés, et audit dans ca_uploads. Appelée via supabase.rpc() côté serveur.';

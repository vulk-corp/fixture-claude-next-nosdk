-- ============================================================
-- 008 — Support des magasins "Autres U" (hors groupement Sageau)
-- ============================================================
-- Contexte produit
-- ----------------
-- Max veut qu'un directeur puisse investiguer pourquoi un rayon d'un
-- autre U sur-performe (benchmark / capitalisation collective).
-- Aujourd'hui :
--   - `magasins` ne contient que les 10 magasins du groupement Sageau
--   - les RLS sur `suivi` filtrent par `user_magasins` (directeur ne voit
--     que ses propres magasins)
--   - les 3 magasins "Autres U" apparaissent dans `ca_data` mais n'ont
--     pas de ligne correspondante en `magasins`, donc createSuiviFromTendance
--     échoue avec « Magasin introuvable ».
--
-- Décision (discussion avec Nico)
-- -------------------------------
-- 1. Modèle : UNE seule table `magasins`, avec une colonne `is_groupement`
--    qui discrimine Sageau (true) vs Autres U (false). Choix fait pour
--    garder l'ingestion, les jointures et le reporting uniformes.
-- 2. Lecture/écriture des suivis sur Autres U : PARTAGÉE entre tous les
--    directeurs + admins. Cohérent avec le cas d'usage benchmark.
-- 3. Timing : maintenant, avant de finir A5 (Suivre button) et de merger.
--
-- Ce que fait cette migration
-- ---------------------------
--   1. ALTER magasins ADD is_groupement boolean DEFAULT true
--   2. INSERT des 3 Autres U identifiés dans ca_data, avec is_groupement=false
--   3. Ajoute 5 policies RLS sur suivi + suivi_activite pour ouvrir
--      l'accès partagé sur is_groupement=false
--      (les policies existantes directeur_*_own_suivi sont CONSERVÉES :
--       elles régissent l'accès aux magasins du groupement)
-- ============================================================

-- ─── 1. Colonne is_groupement ────────────────────────────────────────────────

ALTER TABLE public.magasins
  ADD COLUMN IF NOT EXISTS is_groupement boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.magasins.is_groupement IS
  'true  = magasin du groupement Sageau SA (accès suivi via user_magasins). '
  'false = magasin hors-groupement (Autres U, benchmark) : accès suivi '
  'partagé entre tous les directeurs et admins.';

-- ─── 2. Insertion idempotente des 3 Autres U ─────────────────────────────────
-- Pour Autres U on utilise la même chaîne pour `nom` et `nom_uperf` : il n'y
-- a pas de « jolie » fiche humaine à maintenir (ce sont des benchmarks), donc
-- on laisse le nom UPERF brut faire foi côté UI.
-- WHERE NOT EXISTS plutôt que ON CONFLICT : l'index unique sur nom_uperf est
-- partiel (WHERE nom_uperf IS NOT NULL) → syntaxe ON CONFLICT plus lourde.

INSERT INTO public.magasins (nom, nom_uperf, is_groupement, actif)
SELECT 'HYPER U LA ROCHELLE BEAULIEU', 'HYPER U LA ROCHELLE BEAULIEU', false, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.magasins WHERE nom_uperf = 'HYPER U LA ROCHELLE BEAULIEU'
);

INSERT INTO public.magasins (nom, nom_uperf, is_groupement, actif)
SELECT 'SUPER U PARIS CUSTINE', 'SUPER U PARIS CUSTINE', false, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.magasins WHERE nom_uperf = 'SUPER U PARIS CUSTINE'
);

INSERT INTO public.magasins (nom, nom_uperf, is_groupement, actif)
SELECT 'U EXPRESS UTILE LA ROCHELLE', 'U EXPRESS UTILE LA ROCHELLE', false, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.magasins WHERE nom_uperf = 'U EXPRESS UTILE LA ROCHELLE'
);

-- ─── 3. Policies suivi : accès partagé sur is_groupement=false ───────────────
-- On NE TOUCHE PAS aux policies existantes :
--   - admin_all_suivi            (admin voit tout, via is_admin() depuis 007)
--   - directeur_read_own_suivi   (directeur voit ses magasins du groupement)
--   - directeur_write_own_suivi
--   - directeur_insert_own_suivi
-- RLS fait l'UNION (OR) entre toutes les policies d'une même commande, donc
-- ajouter des policies ne restreint jamais l'accès, ça l'ouvre.

DROP POLICY IF EXISTS "directeur_read_shared_suivi"   ON public.suivi;
DROP POLICY IF EXISTS "directeur_write_shared_suivi"  ON public.suivi;
DROP POLICY IF EXISTS "directeur_insert_shared_suivi" ON public.suivi;

CREATE POLICY "directeur_read_shared_suivi" ON public.suivi
  FOR SELECT TO authenticated
  USING (
    magasin_id IN (
      SELECT id FROM public.magasins WHERE is_groupement = false
    )
  );

CREATE POLICY "directeur_write_shared_suivi" ON public.suivi
  FOR UPDATE TO authenticated
  USING (
    magasin_id IN (
      SELECT id FROM public.magasins WHERE is_groupement = false
    )
  )
  WITH CHECK (
    magasin_id IN (
      SELECT id FROM public.magasins WHERE is_groupement = false
    )
  );

CREATE POLICY "directeur_insert_shared_suivi" ON public.suivi
  FOR INSERT TO authenticated
  WITH CHECK (
    magasin_id IN (
      SELECT id FROM public.magasins WHERE is_groupement = false
    )
  );

-- ─── 4. Policies suivi_activite : même logique ───────────────────────────────

DROP POLICY IF EXISTS "directeur_read_activite_shared_suivi" ON public.suivi_activite;
DROP POLICY IF EXISTS "directeur_comment_shared_suivi"       ON public.suivi_activite;

CREATE POLICY "directeur_read_activite_shared_suivi" ON public.suivi_activite
  FOR SELECT TO authenticated
  USING (
    suivi_id IN (
      SELECT s.id FROM public.suivi s
      JOIN public.magasins m ON m.id = s.magasin_id
      WHERE m.is_groupement = false
    )
  );

CREATE POLICY "directeur_comment_shared_suivi" ON public.suivi_activite
  FOR INSERT TO authenticated
  WITH CHECK (
    type = 'comment'
    AND suivi_id IN (
      SELECT s.id FROM public.suivi s
      JOIN public.magasins m ON m.id = s.magasin_id
      WHERE m.is_groupement = false
    )
  );

-- ============================================================
-- VÉRIFICATIONS À JOUER APRÈS APPLICATION (SQL Editor)
-- ============================================================
-- 1) Colonne présente + 3 Autres U insérés :
--    SELECT nom, nom_uperf, is_groupement, actif
--    FROM public.magasins
--    ORDER BY is_groupement DESC, nom;
--    → 10 lignes is_groupement=true (Sageau) + 3 lignes is_groupement=false (Autres U)
--
-- 2) Les 5 nouvelles policies existent :
--    SELECT tablename, policyname
--    FROM pg_policies
--    WHERE policyname IN (
--      'directeur_read_shared_suivi',
--      'directeur_write_shared_suivi',
--      'directeur_insert_shared_suivi',
--      'directeur_read_activite_shared_suivi',
--      'directeur_comment_shared_suivi'
--    )
--    ORDER BY tablename, policyname;
--    → 5 lignes
--
-- 3) Test UI (après redeploy preprod) :
--    - Connecte-toi comme directeur (non-admin) sur /tendances
--    - Clique "Suivre" sur une ligne d'un Autre U (ex. HYPER U LA ROCHELLE)
--    - La ligne doit se créer sans erreur
--    - Va sur /suivi : la ligne doit apparaître
-- ============================================================

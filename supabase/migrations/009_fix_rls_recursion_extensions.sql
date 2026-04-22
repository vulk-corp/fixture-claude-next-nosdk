-- ============================================================
-- 009 — Fix RLS infinite recursion sur tables extensions + ingestion
-- ============================================================
-- Problème
-- --------
-- Suite à la 007 (qui a déjà corrigé profiles / magasins / user_magasins /
-- suivi / suivi_activite), il reste 8 policies créées en 002/004 qui
-- utilisent encore le pattern récursif :
--   USING ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')
--
-- Tables concernées :
--   • magasin_notes        (admin_write, 002:205-208)
--   • filieres             (admin_write, 002:217-220)
--   • secteurs             (admin_write, 002:229-232)
--   • familles_caisse      (admin_write, 002:241-244)
--   • ca_data              (admin_write, 002:253-256)
--   • seuils_config        (admin_write, 002:265-268)
--   • seuils_overrides     (admin_write, 002:277-280)
--   • ca_uploads           (read,        004:99-101) — pattern IN ('admin','uploader')
--
-- Pourquoi c'est un problème même après la 007 ?
-- ----------------------------------------------
-- La 007 a bien rendu les policies SUR profiles non-récursives, donc
-- techniquement un SELECT FROM profiles depuis une autre table ne boucle
-- PLUS à l'infini. Mais :
--   1) Performance — chaque évaluation RLS fait un SELECT nested FROM profiles
--      (pas de cache), vs. is_admin() STABLE qui est exécuté 1 fois par query
--   2) Sécurité — si un jour on réintroduit un pattern récursif dans une
--      policy profiles (ex. besoin d'un check plus fin), tout explose à nouveau
--   3) Cohérence — on a 2 façons de vérifier "est admin ?" dans le codebase
--
-- Conséquence pratique aujourd'hui : app/actions/seuils.ts (ligne 63-65)
-- commente explicitement qu'on utilise service_role partout pour contourner
-- ce risque. On veut pouvoir à terme retirer ces contournements.
--
-- Solution
-- --------
-- 1. Réutiliser la fonction is_admin() créée en 007
-- 2. Créer is_admin_or_uploader() pour ca_uploads (qui accepte 2 rôles)
-- 3. DROP + CREATE les 8 policies en utilisant ces helpers
--
-- Cette migration N'EST PAS IDEMPOTENTE au niveau des DROP (on utilise
-- DROP POLICY IF EXISTS pour être safe en cas de re-jeu).
-- ============================================================

-- ─── 1. Helper function pour ca_uploads (admin OU uploader) ───────────────────

CREATE OR REPLACE FUNCTION public.is_admin_or_uploader()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('admin', 'uploader')
      AND actif = true
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin_or_uploader() TO authenticated;

COMMENT ON FUNCTION public.is_admin_or_uploader() IS
  'Vérifie si l''utilisateur courant est admin OU uploader actif. '
  'SECURITY DEFINER pour contourner la RLS sur profiles depuis une policy. '
  'Utilisé par read_ca_uploads.';

-- ─── 2. Policies ADMIN_WRITE (pattern 002) — refactor avec is_admin() ─────────
-- Pour chaque table, on garde la policy read_* inchangée (USING(true), non
-- récursive) et on remplace admin_write_* par la version avec is_admin().

-- magasin_notes
DROP POLICY IF EXISTS admin_write_magasin_notes ON public.magasin_notes;
CREATE POLICY admin_write_magasin_notes ON public.magasin_notes
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- filieres
DROP POLICY IF EXISTS admin_write_filieres ON public.filieres;
CREATE POLICY admin_write_filieres ON public.filieres
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- secteurs
DROP POLICY IF EXISTS admin_write_secteurs ON public.secteurs;
CREATE POLICY admin_write_secteurs ON public.secteurs
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- familles_caisse
DROP POLICY IF EXISTS admin_write_familles_caisse ON public.familles_caisse;
CREATE POLICY admin_write_familles_caisse ON public.familles_caisse
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ca_data
DROP POLICY IF EXISTS admin_write_ca_data ON public.ca_data;
CREATE POLICY admin_write_ca_data ON public.ca_data
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- seuils_config
DROP POLICY IF EXISTS admin_write_seuils_config ON public.seuils_config;
CREATE POLICY admin_write_seuils_config ON public.seuils_config
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- seuils_overrides
DROP POLICY IF EXISTS admin_write_seuils_overrides ON public.seuils_overrides;
CREATE POLICY admin_write_seuils_overrides ON public.seuils_overrides
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ─── 3. Policy READ ca_uploads (pattern 004) — is_admin_or_uploader() ─────────

DROP POLICY IF EXISTS read_ca_uploads ON public.ca_uploads;
CREATE POLICY read_ca_uploads ON public.ca_uploads
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_uploader());

-- Note : pas de policy INSERT/UPDATE/DELETE sur ca_uploads — les écritures
-- passent par service_role côté serveur (voir 004_ingestion.sql ligne 103-104).

-- ============================================================
-- VÉRIFICATIONS À JOUER APRÈS APPLICATION (en SQL Editor Supabase)
-- ============================================================
-- 1) Les 2 helpers existent et sont SECURITY DEFINER :
--
--    SELECT proname, prosecdef, provolatile
--    FROM pg_proc
--    WHERE proname IN ('is_admin', 'is_admin_or_uploader')
--      AND pronamespace = 'public'::regnamespace;
--
--    → prosecdef = true (les deux)
--    → provolatile = 's' (STABLE)
--
-- 2) Les 8 policies sont bien recréées avec l'appel fonction (plus de SELECT inline) :
--
--    SELECT tablename, policyname,
--           pg_get_expr(polqual, polrelid) AS using_expr,
--           pg_get_expr(polwithcheck, polrelid) AS check_expr
--    FROM pg_policies p
--    JOIN pg_policy pol ON pol.polname = p.policyname
--    WHERE policyname IN (
--      'admin_write_magasin_notes',
--      'admin_write_filieres',
--      'admin_write_secteurs',
--      'admin_write_familles_caisse',
--      'admin_write_ca_data',
--      'admin_write_seuils_config',
--      'admin_write_seuils_overrides',
--      'read_ca_uploads'
--    )
--    ORDER BY tablename, policyname;
--
--    → using_expr doit contenir is_admin() ou is_admin_or_uploader()
--    → plus aucun SELECT FROM profiles inline
--
-- 3) Test fonctionnel : connecté comme admin, depuis l'UI :
--    - /administration/seuils → modifier un seuil → vérifier qu'il save
--      (aujourd'hui ça marche via service_role ; après 009, si on bascule
--       seuils.ts sur le client session, ça doit marcher aussi)
--    - /tendances → tout continue de marcher (pas de régression)
--
-- 4) Test négatif : connecté comme directeur (pas admin), essayer d'insérer
--    dans seuils_config via SQL Editor avec un token session utilisateur —
--    doit renvoyer "new row violates row-level security policy" (pas d'erreur
--    de récursion).
-- ============================================================

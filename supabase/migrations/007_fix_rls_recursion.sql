-- ============================================================
-- 007 — Fix RLS infinite recursion sur `profiles`
-- ============================================================
-- Problème
-- --------
-- Les policies existantes utilisent le pattern :
--   USING ((SELECT role FROM profiles WHERE id = auth.uid()) = 'admin')
-- Ce SELECT déclenche lui-même la RLS sur `profiles` → boucle infinie.
-- L'erreur apparaît dès qu'une session utilisateur (non service_role)
-- tente de lire n'importe quelle table protégée :
--   « infinite recursion detected in policy for relation "profiles" »
--
-- Le bug est masqué jusqu'ici parce que la plupart des server actions
-- utilisent le client service_role (qui bypass la RLS). Dès qu'on passe
-- en session utilisateur (ex. createSuiviFromTendance), ça casse.
--
-- Solution
-- --------
-- Fonction SECURITY DEFINER qui lit `profiles` avec les droits du owner
-- de la fonction (postgres) — bypasse donc la RLS. On l'utilise dans
-- toutes les policies "admin".
-- ============================================================

-- ─── 1. Helper function ──────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND actif = true
  );
$$;

-- Grant à authenticated + anon (anon ne devrait jamais appeler ça mais
-- par sécurité on restreint : l'usage dans USING() est implicite pour
-- le rôle qui exécute la requête).
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

COMMENT ON FUNCTION public.is_admin() IS
  'Vérifie si l''utilisateur courant (auth.uid()) est admin actif. '
  'SECURITY DEFINER pour contourner la RLS sur profiles depuis une policy.';

-- ─── 2. Policies profiles ────────────────────────────────────────────────────

DROP POLICY IF EXISTS "admin_all_profiles" ON public.profiles;

CREATE POLICY "admin_all_profiles" ON public.profiles
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- "user_own_profile" n'a pas de recursion (id = auth.uid() direct) → pas touchée

-- ─── 3. Policies magasins ────────────────────────────────────────────────────

DROP POLICY IF EXISTS "admin_write_magasins" ON public.magasins;

CREATE POLICY "admin_write_magasins" ON public.magasins
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- "authenticated_read_magasins" est USING(true) → pas touchée

-- ─── 4. Policies user_magasins ───────────────────────────────────────────────

DROP POLICY IF EXISTS "admin_all_user_magasins" ON public.user_magasins;

CREATE POLICY "admin_all_user_magasins" ON public.user_magasins
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- "user_own_magasins" fait user_id = auth.uid() direct → pas touchée

-- ─── 5. Policies suivi (migration 006) ───────────────────────────────────────

DROP POLICY IF EXISTS "admin_all_suivi" ON public.suivi;

CREATE POLICY "admin_all_suivi" ON public.suivi
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ─── 6. Policies suivi_activite (migration 006) ──────────────────────────────

DROP POLICY IF EXISTS "admin_all_suivi_activite" ON public.suivi_activite;

CREATE POLICY "admin_all_suivi_activite" ON public.suivi_activite
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================
-- VÉRIFICATIONS À JOUER APRÈS APPLICATION (en SQL Editor)
-- ============================================================
-- 1) La fonction existe :
--    SELECT proname, prosecdef FROM pg_proc
--    WHERE proname = 'is_admin' AND pronamespace = 'public'::regnamespace;
--    → prosecdef = true (SECURITY DEFINER)
--
-- 2) Les 5 policies sont recréées :
--    SELECT schemaname, tablename, policyname
--    FROM pg_policies
--    WHERE policyname IN (
--      'admin_all_profiles', 'admin_write_magasins', 'admin_all_user_magasins',
--      'admin_all_suivi', 'admin_all_suivi_activite'
--    )
--    ORDER BY tablename, policyname;
--
-- 3) Test en session utilisateur (dans l'app, pas SQL Editor) :
--    - Connecte-toi comme admin
--    - Clique "Suivre" sur Tendances
--    - La ligne doit être créée sans erreur
-- ============================================================

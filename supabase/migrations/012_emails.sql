-- =====================================================================
-- Migration 012 — Notifications email (digest hebdomadaire post-ingestion)
--
-- Objectif produit :
--   Après chaque commit d'ingestion CA réussi, on envoie un email récap
--   à chaque directeur (scopé sur ses magasins) et un email "pilotage
--   groupement" aux admins.
--
-- Architecture toggle (3 niveaux) :
--   1. Master switch global (admin)        → email_settings.weekly_digest_enabled
--   2. Mode test/prod (admin)              → email_settings.weekly_digest_mode
--      - 'test' : envoi uniquement aux emails listés dans email_test_recipients
--      - 'prod' : envoi à tous les directeurs/admins actifs avec opt-in ON
--   3. Opt-in individuel (chaque user)     → profiles.email_weekly_digest
--
-- Sécurité RLS :
--   - email_settings : admin écrit ; tout authentifié lit (le code app
--     doit vérifier le toggle avant d'envoyer, donc lecture nécessaire).
--   - email_test_recipients : admin all.
--   - email_log : admin all ; directeur lit ses propres logs (debug perso).
--   - profiles.email_weekly_digest : on expose une RPC dédiée pour que
--     chaque user update SON propre opt-in sans ouvrir UPDATE profiles
--     en grand.
--
-- Anti-doublon :
--   email_log.unique_send (user_id, template, semaine, annee) WHERE status='sent'
--   → garantit qu'un user ne peut pas recevoir 2 fois le même digest pour
--   la même semaine, même si l'ingestion est rejouée.
--
-- Idempotente : DROP IF EXISTS partout, sécurité re-jeu.
-- =====================================================================


-- ─── 1. Table email_settings (configuration globale) ─────────────────

CREATE TABLE IF NOT EXISTS public.email_settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.email_settings IS
  'Configuration globale des notifications email. Une ligne par clé. '
  'Lu par le code avant chaque envoi pour respecter le toggle admin.';

-- Seed initial (idempotent : INSERT ... ON CONFLICT)
INSERT INTO public.email_settings (key, value) VALUES
  ('weekly_digest_enabled', 'false'::jsonb),
  ('weekly_digest_mode',    '"test"'::jsonb)
ON CONFLICT (key) DO NOTHING;


-- ─── 2. Table email_test_recipients (whitelist mode test) ────────────

CREATE TABLE IF NOT EXISTS public.email_test_recipients (
  email      TEXT PRIMARY KEY,
  added_by   UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  added_at   TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE public.email_test_recipients IS
  'Whitelist d''emails recevant les digests quand mode = ''test''. '
  'Permet à l''admin de tester sans spammer la prod.';


-- ─── 3. Colonne profiles.email_weekly_digest (opt-in individuel) ─────

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email_weekly_digest BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN public.profiles.email_weekly_digest IS
  'Opt-in individuel pour le digest hebdomadaire. TRUE par défaut '
  '(inscrit d''office), peut être basculé via update_my_email_preferences().';


-- ─── 4. Table email_log (historique + anti-doublon) ──────────────────

CREATE TABLE IF NOT EXISTS public.email_log (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_email  TEXT NOT NULL,
  template         TEXT NOT NULL,                         -- 'weekly_digest_directeur' / 'weekly_digest_admin'
  semaine          INT,
  annee            INT,
  status           TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
  resend_id        TEXT,                                  -- id retourné par Resend pour tracer
  error            TEXT,                                  -- message d'erreur si status='failed'
  metadata         JSONB,                                 -- payload résumé (nb tendances, nb suivis, etc.)
  sent_at          TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE public.email_log IS
  'Historique de tous les envois email + tentatives. Sert au debug et à '
  'l''anti-doublon (cf. unique index ci-dessous).';

-- Anti-doublon : un user ne peut pas recevoir 2 fois le même template
-- pour la même semaine. Si le commit d'ingestion est rejoué, le 2e essai
-- d'INSERT lèvera une violation → handled côté code par un upsert/skip.
CREATE UNIQUE INDEX IF NOT EXISTS email_log_unique_send
  ON public.email_log (user_id, template, semaine, annee)
  WHERE status = 'sent';

-- Index pour les queries de debug par user / par template
CREATE INDEX IF NOT EXISTS email_log_user_idx     ON public.email_log (user_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS email_log_template_idx ON public.email_log (template, sent_at DESC);


-- ─── 5. Trigger updated_at sur email_settings ────────────────────────

DROP TRIGGER IF EXISTS email_settings_updated_at ON public.email_settings;
CREATE TRIGGER email_settings_updated_at
  BEFORE UPDATE ON public.email_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();


-- ─── 6. RPC update_my_email_preferences (opt-in user-self) ───────────
-- Permet à un user d'update SON propre opt-in sans ouvrir UPDATE profiles.

CREATE OR REPLACE FUNCTION public.update_my_email_preferences(
  p_weekly_digest BOOLEAN
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE public.profiles
  SET email_weekly_digest = p_weekly_digest
  WHERE id = v_user_id;

  RETURN p_weekly_digest;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_my_email_preferences(BOOLEAN) TO authenticated;

COMMENT ON FUNCTION public.update_my_email_preferences(BOOLEAN) IS
  'Permet à un user authentifié de modifier SON propre opt-in digest. '
  'SECURITY DEFINER pour contourner l''absence de policy UPDATE profiles.';


-- ─── 7. RLS — email_settings ─────────────────────────────────────────

ALTER TABLE public.email_settings ENABLE ROW LEVEL SECURITY;

-- Lecture : tout authentifié (le code en a besoin pour vérifier le toggle)
DROP POLICY IF EXISTS read_email_settings ON public.email_settings;
CREATE POLICY read_email_settings ON public.email_settings
  FOR SELECT
  TO authenticated
  USING (TRUE);

-- Écriture : admin uniquement
DROP POLICY IF EXISTS admin_write_email_settings ON public.email_settings;
CREATE POLICY admin_write_email_settings ON public.email_settings
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ─── 8. RLS — email_test_recipients ──────────────────────────────────

ALTER TABLE public.email_test_recipients ENABLE ROW LEVEL SECURITY;

-- Admin all (lecture + écriture)
DROP POLICY IF EXISTS admin_all_email_test_recipients ON public.email_test_recipients;
CREATE POLICY admin_all_email_test_recipients ON public.email_test_recipients
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ─── 9. RLS — email_log ──────────────────────────────────────────────

ALTER TABLE public.email_log ENABLE ROW LEVEL SECURITY;

-- Admin all
DROP POLICY IF EXISTS admin_all_email_log ON public.email_log;
CREATE POLICY admin_all_email_log ON public.email_log
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Directeur : lecture de SES propres logs (debug "ai-je reçu mon email ?")
DROP POLICY IF EXISTS directeur_read_own_email_log ON public.email_log;
CREATE POLICY directeur_read_own_email_log ON public.email_log
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Insertion : faite uniquement via service_role côté serveur (orchestrateur).
-- Pas de policy INSERT pour authenticated → bloqué par RLS, ce qui est voulu.


-- ─── 10. GRANTS PostgREST ────────────────────────────────────────────

GRANT SELECT                         ON public.email_settings        TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_settings        TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_test_recipients TO service_role;
GRANT SELECT                         ON public.email_test_recipients TO authenticated;
GRANT SELECT                         ON public.email_log             TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_log             TO service_role;

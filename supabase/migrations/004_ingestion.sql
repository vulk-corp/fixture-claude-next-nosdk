-- =====================================================================
-- Migration 004 — Module d'ingestion hebdomadaire (CA Excel UPERF)
--
-- Ajoute :
--   1. magasins.nom_uperf              → mapping nom Excel UPERF ↔ magasin
--   2. familles_caisse.auto_created    → flag pour les familles créées à l'import
--   3. profiles.role : ajout du rôle 'uploader'
--   4. Table ca_uploads                → audit des imports hebdomadaires
--   5. RLS sur ca_uploads
--   6. Pré-remplissage nom_uperf pour les 10 magasins Sageau (d'après le
--      fichier Excel UPERF observé lors du sprint ingestion)
--
-- Idempotente : peut être rejouée sans effet de bord.
-- =====================================================================


-- ─── 1. magasins.nom_uperf ───────────────────────────────────────────

ALTER TABLE public.magasins
  ADD COLUMN IF NOT EXISTS nom_uperf text;

-- Unicité partielle (NULL autorisé pour les magasins pas encore mappés)
CREATE UNIQUE INDEX IF NOT EXISTS uniq_magasins_nom_uperf
  ON public.magasins(nom_uperf)
  WHERE nom_uperf IS NOT NULL;

COMMENT ON COLUMN public.magasins.nom_uperf IS
  'Nom exact tel qu''il apparaît dans les exports Excel UPERF. Sert de clé de matching à l''ingestion.';


-- ─── 2. familles_caisse.auto_created ─────────────────────────────────

ALTER TABLE public.familles_caisse
  ADD COLUMN IF NOT EXISTS auto_created boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.familles_caisse.auto_created IS
  'true si la famille a été créée automatiquement lors d''un import (absente du référentiel initial). À valider/renommer manuellement ensuite.';

CREATE INDEX IF NOT EXISTS idx_familles_auto_created
  ON public.familles_caisse(auto_created)
  WHERE auto_created = true;


-- ─── 3. profiles.role : ajout du rôle 'uploader' ─────────────────────
-- On DROP puis recrée la contrainte CHECK (le nom auto-généré peut varier)

DO $$
DECLARE
  v_constraint_name text;
BEGIN
  SELECT conname INTO v_constraint_name
  FROM pg_constraint
  WHERE conrelid = 'public.profiles'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%role%'
  LIMIT 1;

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', v_constraint_name);
  END IF;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('admin', 'directeur', 'uploader'));


-- ─── 4. Table ca_uploads (audit des imports) ─────────────────────────

CREATE TABLE IF NOT EXISTS public.ca_uploads (
  id                     uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  fichier                text        NOT NULL,
  annee                  smallint    NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  semaine                smallint    NOT NULL CHECK (semaine BETWEEN 1 AND 53),
  date_debut             date        NOT NULL,
  nb_lignes              integer     NOT NULL DEFAULT 0,
  nb_magasins            integer     NOT NULL DEFAULT 0,
  nb_nouvelles_familles  integer     NOT NULL DEFAULT 0,
  statut                 text        NOT NULL CHECK (statut IN ('ok', 'partial', 'failed')),
  erreur                 text,
  created_at             timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ca_uploads_created  ON public.ca_uploads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ca_uploads_semaine  ON public.ca_uploads(annee, semaine);

COMMENT ON TABLE public.ca_uploads IS
  'Journal d''audit des imports hebdomadaires de CA (1 ligne par upload Excel).';


-- ─── 5. RLS sur ca_uploads ───────────────────────────────────────────

ALTER TABLE public.ca_uploads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS read_ca_uploads ON public.ca_uploads;

-- Admin + uploader peuvent lire l'historique
CREATE POLICY read_ca_uploads ON public.ca_uploads
  FOR SELECT TO authenticated
  USING ((SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('admin', 'uploader'));

-- Écritures : uniquement via service_role côté serveur (bypass RLS),
-- pas de policy INSERT côté client.


-- ─── 6. Pré-remplissage nom_uperf pour les 10 magasins Sageau ────────
-- (d'après les en-têtes R3 du fichier UPERF observé le 18/04/2026)

UPDATE public.magasins SET nom_uperf = 'VAUCRESSON'              WHERE nom = 'Vaucresson'              AND nom_uperf IS NULL;
UPDATE public.magasins SET nom_uperf = 'LE CHESNAY POTTIER SU'   WHERE nom = 'Le Chesnay Pottier'      AND nom_uperf IS NULL;
UPDATE public.magasins SET nom_uperf = 'LE PORT MARLY SU'        WHERE nom = 'Le Port Marly'           AND nom_uperf IS NULL;
UPDATE public.magasins SET nom_uperf = 'NOISY LE ROI SU'         WHERE nom = 'Noisy le Roi'            AND nom_uperf IS NULL;
UPDATE public.magasins SET nom_uperf = 'LE PLESSIS ROBINSON'     WHERE nom = 'Le Plessis Robinson'     AND nom_uperf IS NULL;
UPDATE public.magasins SET nom_uperf = 'VERSAILLES'              WHERE nom = 'Versailles'              AND nom_uperf IS NULL;
UPDATE public.magasins SET nom_uperf = 'POISSY'                  WHERE nom = 'Poissy'                  AND nom_uperf IS NULL;
UPDATE public.magasins SET nom_uperf = 'SAVIGNY SUR ORGE'        WHERE nom = 'Savigny sur Orge'        AND nom_uperf IS NULL;
UPDATE public.magasins SET nom_uperf = 'ROCQUENCOURT'            WHERE nom = 'Rocquencourt'            AND nom_uperf IS NULL;
UPDATE public.magasins SET nom_uperf = 'LE CHESNAY LOUVECIENNES' WHERE nom = 'Le Chesnay Louveciennes' AND nom_uperf IS NULL;

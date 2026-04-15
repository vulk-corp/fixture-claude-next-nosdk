-- =====================================================================
-- Migration 002 — Extensions schéma
--
-- Ajoute :
--   1. Enrichissement table magasins (+17 colonnes)
--   2. Table magasin_notes (journal par magasin)
--   3. Référentiel filieres / secteurs / familles_caisse
--   4. Table ca_data (remplacement du JSON bundlé)
--   5. Tables seuils_config (singleton) + seuils_overrides
--   6. Fonction trigger + triggers updated_at
--   7. RLS + policies sur toutes les nouvelles tables
-- =====================================================================


-- ─── 1. Enrichissement table magasins ────────────────────────────────

ALTER TABLE public.magasins
  ADD COLUMN IF NOT EXISTS code              text,
  ADD COLUMN IF NOT EXISTS ville             text,
  ADD COLUMN IF NOT EXISTS code_postal       text,
  ADD COLUMN IF NOT EXISTS appartenance      text NOT NULL DEFAULT 'groupement'
    CHECK (appartenance IN ('groupement','reseau')),
  ADD COLUMN IF NOT EXISTS enseigne          text
    CHECK (enseigne IN ('cooperative-u','monoprix')),
  ADD COLUMN IF NOT EXISTS format            text
    CHECK (format IN ('hyper','super','express','marche')),
  ADD COLUMN IF NOT EXISTS type_localisation text
    CHECK (type_localisation IN ('urbain','periurbain','rural')),
  ADD COLUMN IF NOT EXISTS surface           integer CHECK (surface IS NULL OR surface > 0),
  ADD COLUMN IF NOT EXISTS date_ouverture    date,
  ADD COLUMN IF NOT EXISTS date_renovation   date,
  ADD COLUMN IF NOT EXISTS date_reprise      date,
  ADD COLUMN IF NOT EXISTS service_drive     boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS service_livraison boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS service_traiteur  boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS service_location  boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS data_status       text NOT NULL DEFAULT 'ok'
    CHECK (data_status IN ('ok','late','none')),
  ADD COLUMN IF NOT EXISTS archived          boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at        timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_magasins_appartenance ON public.magasins(appartenance);
CREATE INDEX IF NOT EXISTS idx_magasins_archived     ON public.magasins(archived);


-- ─── 2. Table magasin_notes ──────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.magasin_notes (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  magasin_id  uuid        NOT NULL REFERENCES public.magasins(id) ON DELETE CASCADE,
  author_id   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  text        text        NOT NULL CHECK (length(trim(text)) > 0),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_magasin_notes_magasin
  ON public.magasin_notes(magasin_id, created_at DESC);


-- ─── 3. Référentiel filières / secteurs / familles_caisse ────────────

CREATE TABLE IF NOT EXISTS public.filieres (
  id        smallserial PRIMARY KEY,
  code      text        NOT NULL UNIQUE,
  libelle   text        NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.secteurs (
  id          smallserial PRIMARY KEY,
  filiere_id  smallint    NOT NULL REFERENCES public.filieres(id) ON DELETE RESTRICT,
  code        text        NOT NULL,
  libelle     text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (filiere_id, code)
);

CREATE INDEX IF NOT EXISTS idx_secteurs_filiere ON public.secteurs(filiere_id);

CREATE TABLE IF NOT EXISTS public.familles_caisse (
  id          serial      PRIMARY KEY,
  secteur_id  smallint    NOT NULL REFERENCES public.secteurs(id) ON DELETE RESTRICT,
  code        text        NOT NULL,
  libelle     text        NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (secteur_id, code)
);

CREATE INDEX IF NOT EXISTS idx_familles_secteur ON public.familles_caisse(secteur_id);


-- ─── 4. Table ca_data ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.ca_data (
  id                bigserial   PRIMARY KEY,
  annee             smallint    NOT NULL CHECK (annee BETWEEN 2000 AND 2100),
  semaine           smallint    NOT NULL CHECK (semaine BETWEEN 1 AND 53),
  date_debut        date        NOT NULL,
  magasin           text        NOT NULL,                     -- nom brut, comme dans le JSON actuel
  filiere_id        smallint    REFERENCES public.filieres(id)        ON DELETE RESTRICT,
  secteur_id        smallint    REFERENCES public.secteurs(id)        ON DELETE RESTRICT,
  famille_caisse_id integer     REFERENCES public.familles_caisse(id) ON DELETE RESTRICT,
  ca                numeric(14,2) NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),

  -- Un enregistrement par (magasin, semaine, filière/secteur/famille)
  UNIQUE (annee, semaine, magasin, filiere_id, secteur_id, famille_caisse_id)
);

CREATE INDEX IF NOT EXISTS idx_ca_data_semaine  ON public.ca_data(annee, semaine);
CREATE INDEX IF NOT EXISTS idx_ca_data_magasin  ON public.ca_data(magasin);
CREATE INDEX IF NOT EXISTS idx_ca_data_filiere  ON public.ca_data(filiere_id);
CREATE INDEX IF NOT EXISTS idx_ca_data_secteur  ON public.ca_data(secteur_id);
CREATE INDEX IF NOT EXISTS idx_ca_data_famille  ON public.ca_data(famille_caisse_id);


-- ─── 5. Seuils ───────────────────────────────────────────────────────

-- Singleton : une seule ligne id=1 autorisée
CREATE TABLE IF NOT EXISTS public.seuils_config (
  id                smallint    PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  z_court_terme     numeric     NOT NULL DEFAULT 2    CHECK (z_court_terme > 0),
  z_long_terme      numeric     NOT NULL DEFAULT 1.5  CHECK (z_long_terme  > 0),
  fenetre_glissante integer     NOT NULL DEFAULT 4    CHECK (fenetre_glissante BETWEEN 2 AND 52),
  streak_orange     integer     NOT NULL DEFAULT 2    CHECK (streak_orange >= 1),
  streak_rouge      integer     NOT NULL DEFAULT 4    CHECK (streak_rouge  >= 1),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  updated_by        uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  CHECK (streak_rouge >= streak_orange)
);

-- Ligne par défaut
INSERT INTO public.seuils_config (id) VALUES (1)
  ON CONFLICT (id) DO NOTHING;

-- Overrides (secteur + famille optionnelle)
CREATE TABLE IF NOT EXISTS public.seuils_overrides (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  secteur_id         smallint    NOT NULL REFERENCES public.secteurs(id)        ON DELETE CASCADE,
  famille_caisse_id  integer              REFERENCES public.familles_caisse(id) ON DELETE CASCADE,
  z_court_terme      numeric     CHECK (z_court_terme IS NULL OR z_court_terme > 0),
  z_long_terme       numeric     CHECK (z_long_terme  IS NULL OR z_long_terme  > 0),
  fenetre_glissante  integer     CHECK (fenetre_glissante IS NULL OR fenetre_glissante BETWEEN 2 AND 52),
  streak_orange      integer     CHECK (streak_orange IS NULL OR streak_orange >= 1),
  streak_rouge       integer     CHECK (streak_rouge  IS NULL OR streak_rouge  >= 1),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  -- Un seul override par (secteur, famille) — famille NULL = override au niveau secteur
  UNIQUE (secteur_id, famille_caisse_id)
);


-- ─── 6. Trigger updated_at générique ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_magasins_updated_at        ON public.magasins;
CREATE TRIGGER trg_magasins_updated_at
  BEFORE UPDATE ON public.magasins
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_seuils_config_updated_at   ON public.seuils_config;
CREATE TRIGGER trg_seuils_config_updated_at
  BEFORE UPDATE ON public.seuils_config
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_seuils_overrides_updated_at ON public.seuils_overrides;
CREATE TRIGGER trg_seuils_overrides_updated_at
  BEFORE UPDATE ON public.seuils_overrides
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- ─── 7. RLS — activation ─────────────────────────────────────────────

ALTER TABLE public.magasin_notes     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.filieres          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.secteurs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.familles_caisse   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ca_data           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seuils_config     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seuils_overrides  ENABLE ROW LEVEL SECURITY;


-- ─── 7. RLS — policies ───────────────────────────────────────────────
-- Règle générale :
--   • Tous les users authentifiés LISENT
--   • Seuls les admins ÉCRIVENT (INSERT/UPDATE/DELETE)

-- magasin_notes
DROP POLICY IF EXISTS read_magasin_notes  ON public.magasin_notes;
DROP POLICY IF EXISTS admin_write_magasin_notes ON public.magasin_notes;

CREATE POLICY read_magasin_notes ON public.magasin_notes
  FOR SELECT TO authenticated USING (true);

CREATE POLICY admin_write_magasin_notes ON public.magasin_notes
  FOR ALL TO authenticated
  USING      ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')
  WITH CHECK ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin');

-- filieres
DROP POLICY IF EXISTS read_filieres        ON public.filieres;
DROP POLICY IF EXISTS admin_write_filieres ON public.filieres;

CREATE POLICY read_filieres ON public.filieres
  FOR SELECT TO authenticated USING (true);

CREATE POLICY admin_write_filieres ON public.filieres
  FOR ALL TO authenticated
  USING      ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')
  WITH CHECK ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin');

-- secteurs
DROP POLICY IF EXISTS read_secteurs        ON public.secteurs;
DROP POLICY IF EXISTS admin_write_secteurs ON public.secteurs;

CREATE POLICY read_secteurs ON public.secteurs
  FOR SELECT TO authenticated USING (true);

CREATE POLICY admin_write_secteurs ON public.secteurs
  FOR ALL TO authenticated
  USING      ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')
  WITH CHECK ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin');

-- familles_caisse
DROP POLICY IF EXISTS read_familles_caisse        ON public.familles_caisse;
DROP POLICY IF EXISTS admin_write_familles_caisse ON public.familles_caisse;

CREATE POLICY read_familles_caisse ON public.familles_caisse
  FOR SELECT TO authenticated USING (true);

CREATE POLICY admin_write_familles_caisse ON public.familles_caisse
  FOR ALL TO authenticated
  USING      ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')
  WITH CHECK ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin');

-- ca_data
DROP POLICY IF EXISTS read_ca_data        ON public.ca_data;
DROP POLICY IF EXISTS admin_write_ca_data ON public.ca_data;

CREATE POLICY read_ca_data ON public.ca_data
  FOR SELECT TO authenticated USING (true);

CREATE POLICY admin_write_ca_data ON public.ca_data
  FOR ALL TO authenticated
  USING      ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')
  WITH CHECK ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin');

-- seuils_config
DROP POLICY IF EXISTS read_seuils_config        ON public.seuils_config;
DROP POLICY IF EXISTS admin_write_seuils_config ON public.seuils_config;

CREATE POLICY read_seuils_config ON public.seuils_config
  FOR SELECT TO authenticated USING (true);

CREATE POLICY admin_write_seuils_config ON public.seuils_config
  FOR ALL TO authenticated
  USING      ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')
  WITH CHECK ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin');

-- seuils_overrides
DROP POLICY IF EXISTS read_seuils_overrides        ON public.seuils_overrides;
DROP POLICY IF EXISTS admin_write_seuils_overrides ON public.seuils_overrides;

CREATE POLICY read_seuils_overrides ON public.seuils_overrides
  FOR SELECT TO authenticated USING (true);

CREATE POLICY admin_write_seuils_overrides ON public.seuils_overrides
  FOR ALL TO authenticated
  USING      ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')
  WITH CHECK ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin');


-- ─── Commentaires sur les tables (utile pour documentation auto) ─────

COMMENT ON TABLE public.magasins           IS 'Magasins supervisés (groupement Sageau + réseau externe)';
COMMENT ON TABLE public.magasin_notes      IS 'Journal chronologique de notes par magasin';
COMMENT ON TABLE public.filieres           IS 'Référentiel — niveau 1 de la hiérarchie produit';
COMMENT ON TABLE public.secteurs           IS 'Référentiel — niveau 2 de la hiérarchie produit';
COMMENT ON TABLE public.familles_caisse    IS 'Référentiel — niveau 3 de la hiérarchie produit';
COMMENT ON TABLE public.ca_data            IS 'Chiffre d''affaires hebdomadaire par magasin × filière × secteur × famille';
COMMENT ON TABLE public.seuils_config      IS 'Seuils globaux de détection d''alertes (singleton)';
COMMENT ON TABLE public.seuils_overrides   IS 'Overrides de seuils par secteur (± famille)';

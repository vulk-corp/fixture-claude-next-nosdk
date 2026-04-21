-- ============================================================
-- Zyouane — Migration 006 : Suivi des tendances + activité
-- ============================================================
-- Objectif : persister en BDD ce qui est aujourd'hui en state React
--            (SidePanel tendance + SuiviView) pour pouvoir :
--            - auto-assigner le directeur du magasin en responsable
--            - envoyer des notifs / digests email
--            - tracer qui a fait quoi quand (fil rouge : rendre compte)
--            - construire le dashboard "Mon quotidien" directeur
--
-- Périmètre : tendances uniquement (magasin × secteur × famille_caisse).
-- Extensible plus tard aux alertes Nos U via un champ discriminant.
-- ============================================================

-- ─── TABLE : suivi ────────────────────────────────────────────
CREATE TABLE public.suivi (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Clé métier (identifie la tendance suivie)
  magasin_id         UUID NOT NULL REFERENCES public.magasins(id) ON DELETE CASCADE,
  filiere            TEXT,
  secteur            TEXT,
  famille_caisse     TEXT NOT NULL,

  -- État
  statut             TEXT NOT NULL DEFAULT 'en_attente'
                       CHECK (statut IN ('en_attente', 'en_cours', 'resolu', 'ignore')),
  origine            TEXT
                       CHECK (origine IS NULL OR origine IN (
                         'saisonnalite',
                         'promo_concurrence',
                         'rupture_fournisseur',
                         'action_commerciale',
                         'probleme_qualite',
                         'conjoncture',
                         'autre'
                       )),

  -- Attribution
  responsable_id     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,

  -- Snapshot de la tendance au moment de la mise en suivi
  -- (pour afficher la fiche même si la tendance a bougé depuis)
  tag                TEXT CHECK (tag IN ('court', 'long', 'both')),
  streak             INTEGER,
  ca_en_jeu          NUMERIC,     -- € vs A-1
  evol               NUMERIC,     -- ratio
  ecart              NUMERIC,     -- pts vs groupe

  -- Clôture
  resolved_at        TIMESTAMPTZ,
  resolved_summary   TEXT,        -- "qu'as-tu fait ?" — rempli au passage en 'resolu'

  -- Métadonnées
  created_by         UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  public.suivi IS 'Suivi d''une tendance (magasin × secteur × famille_caisse) : statut, responsable, historique.';
COMMENT ON COLUMN public.suivi.resolved_summary IS 'Résumé d''action au passage en ''resolu''. Obligatoire côté applicatif pour forcer la traçabilité.';

-- Unicité "active" : on ne veut pas 2 suivis ouverts sur le même triplet.
-- Un suivi résolu/ignoré peut coexister avec un nouveau suivi actif (rechute).
CREATE UNIQUE INDEX suivi_unique_active
  ON public.suivi (magasin_id, COALESCE(secteur, ''), famille_caisse)
  WHERE statut IN ('en_attente', 'en_cours');

-- Index de requête
CREATE INDEX idx_suivi_magasin        ON public.suivi (magasin_id);
CREATE INDEX idx_suivi_responsable    ON public.suivi (responsable_id);
CREATE INDEX idx_suivi_statut         ON public.suivi (statut);
CREATE INDEX idx_suivi_updated_at     ON public.suivi (updated_at DESC);

-- ─── TABLE : suivi_activite ───────────────────────────────────
-- Fil chronologique : commentaires + changements d'état (loggués automatiquement).
CREATE TABLE public.suivi_activite (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  suivi_id        UUID NOT NULL REFERENCES public.suivi(id) ON DELETE CASCADE,

  type            TEXT NOT NULL
                    CHECK (type IN (
                      'comment',
                      'created',
                      'statut_change',
                      'responsable_change',
                      'origine_change',
                      'resolved'
                    )),
  -- Pour 'comment' : texte du commentaire.
  -- Pour les *_change : résumé lisible ("en_attente → en_cours").
  content         TEXT,

  -- Détail structuré des changements (pour reconstituer / audit)
  from_value      TEXT,
  to_value        TEXT,

  -- Auteur : FK + dénorm du nom pour conserver l'historique si le user disparaît
  author_id       UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name     TEXT,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.suivi_activite IS 'Fil d''activité chronologique d''un suivi : commentaires utilisateurs + changements d''état loggués automatiquement par trigger.';

CREATE INDEX idx_suivi_activite_suivi     ON public.suivi_activite (suivi_id, created_at DESC);
CREATE INDEX idx_suivi_activite_author    ON public.suivi_activite (author_id);

-- ─── TRIGGER : updated_at sur suivi ───────────────────────────
CREATE OR REPLACE FUNCTION public.suivi_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_suivi_updated_at
  BEFORE UPDATE ON public.suivi
  FOR EACH ROW EXECUTE FUNCTION public.suivi_set_updated_at();

-- ─── TRIGGER : log auto des changements d'état ────────────────
-- À chaque UPDATE sur suivi, on insère automatiquement une ligne dans suivi_activite
-- pour tracer qui a changé quoi. Le trigger récupère l'auteur via auth.uid() + profiles.
CREATE OR REPLACE FUNCTION public.suivi_log_changes()
RETURNS TRIGGER AS $$
DECLARE
  v_author_id   UUID;
  v_author_name TEXT;
BEGIN
  v_author_id := auth.uid();
  SELECT COALESCE(NULLIF(TRIM(CONCAT(prenom, ' ', nom)), ''), 'Système')
    INTO v_author_name
    FROM public.profiles
    WHERE id = v_author_id;

  -- Changement de statut
  IF NEW.statut IS DISTINCT FROM OLD.statut THEN
    INSERT INTO public.suivi_activite
      (suivi_id, type, content, from_value, to_value, author_id, author_name)
    VALUES (
      NEW.id,
      CASE WHEN NEW.statut = 'resolu' THEN 'resolved' ELSE 'statut_change' END,
      OLD.statut || ' → ' || NEW.statut,
      OLD.statut,
      NEW.statut,
      v_author_id,
      v_author_name
    );
    -- Si passage en résolu, stamper resolved_at (si pas déjà fait manuellement)
    IF NEW.statut = 'resolu' AND NEW.resolved_at IS NULL THEN
      NEW.resolved_at := NOW();
    END IF;
  END IF;

  -- Changement de responsable
  IF NEW.responsable_id IS DISTINCT FROM OLD.responsable_id THEN
    INSERT INTO public.suivi_activite
      (suivi_id, type, content, from_value, to_value, author_id, author_name)
    VALUES (
      NEW.id,
      'responsable_change',
      COALESCE(OLD.responsable_id::TEXT, 'non assigné') || ' → ' || COALESCE(NEW.responsable_id::TEXT, 'non assigné'),
      OLD.responsable_id::TEXT,
      NEW.responsable_id::TEXT,
      v_author_id,
      v_author_name
    );
  END IF;

  -- Changement d'origine
  IF NEW.origine IS DISTINCT FROM OLD.origine THEN
    INSERT INTO public.suivi_activite
      (suivi_id, type, content, from_value, to_value, author_id, author_name)
    VALUES (
      NEW.id,
      'origine_change',
      COALESCE(OLD.origine, '∅') || ' → ' || COALESCE(NEW.origine, '∅'),
      OLD.origine,
      NEW.origine,
      v_author_id,
      v_author_name
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- BEFORE UPDATE pour pouvoir modifier NEW.resolved_at si besoin
CREATE TRIGGER trg_suivi_log_changes
  BEFORE UPDATE ON public.suivi
  FOR EACH ROW EXECUTE FUNCTION public.suivi_log_changes();

-- ─── TRIGGER : log 'created' à l'insertion ────────────────────
CREATE OR REPLACE FUNCTION public.suivi_log_created()
RETURNS TRIGGER AS $$
DECLARE
  v_author_name TEXT;
BEGIN
  SELECT COALESCE(NULLIF(TRIM(CONCAT(prenom, ' ', nom)), ''), 'Système')
    INTO v_author_name
    FROM public.profiles
    WHERE id = NEW.created_by;

  INSERT INTO public.suivi_activite
    (suivi_id, type, content, author_id, author_name)
  VALUES (
    NEW.id,
    'created',
    'Mis en suivi',
    NEW.created_by,
    v_author_name
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_suivi_log_created
  AFTER INSERT ON public.suivi
  FOR EACH ROW EXECUTE FUNCTION public.suivi_log_created();

-- ─── ROW LEVEL SECURITY ───────────────────────────────────────
ALTER TABLE public.suivi          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suivi_activite ENABLE ROW LEVEL SECURITY;

-- suivi : admin voit tout, directeur voit les suivis de ses magasins
CREATE POLICY "admin_all_suivi" ON public.suivi
  FOR ALL TO authenticated
  USING (
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  )
  WITH CHECK (
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

CREATE POLICY "directeur_read_own_suivi" ON public.suivi
  FOR SELECT TO authenticated
  USING (
    magasin_id IN (
      SELECT magasin_id FROM public.user_magasins WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "directeur_write_own_suivi" ON public.suivi
  FOR UPDATE TO authenticated
  USING (
    magasin_id IN (
      SELECT magasin_id FROM public.user_magasins WHERE user_id = auth.uid()
    )
  )
  WITH CHECK (
    magasin_id IN (
      SELECT magasin_id FROM public.user_magasins WHERE user_id = auth.uid()
    )
  );

-- Un directeur peut aussi CRÉER un suivi pour ses magasins
-- (utile si on lui laisse cette possibilité dans l'UI plus tard)
CREATE POLICY "directeur_insert_own_suivi" ON public.suivi
  FOR INSERT TO authenticated
  WITH CHECK (
    magasin_id IN (
      SELECT magasin_id FROM public.user_magasins WHERE user_id = auth.uid()
    )
  );

-- suivi_activite : visible via le suivi auquel elle est rattachée
CREATE POLICY "admin_all_suivi_activite" ON public.suivi_activite
  FOR ALL TO authenticated
  USING (
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  )
  WITH CHECK (
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin'
  );

CREATE POLICY "directeur_read_activite_own_suivi" ON public.suivi_activite
  FOR SELECT TO authenticated
  USING (
    suivi_id IN (
      SELECT s.id FROM public.suivi s
      JOIN public.user_magasins um ON um.magasin_id = s.magasin_id
      WHERE um.user_id = auth.uid()
    )
  );

-- Un directeur peut commenter (INSERT type='comment') sur les suivis de ses magasins
CREATE POLICY "directeur_comment_own_suivi" ON public.suivi_activite
  FOR INSERT TO authenticated
  WITH CHECK (
    type = 'comment'
    AND suivi_id IN (
      SELECT s.id FROM public.suivi s
      JOIN public.user_magasins um ON um.magasin_id = s.magasin_id
      WHERE um.user_id = auth.uid()
    )
  );

-- ─── VUE PRATIQUE : suivi enrichi ─────────────────────────────
-- Pour éviter les JOIN côté app à chaque requête de la page Suivi
CREATE OR REPLACE VIEW public.v_suivi AS
SELECT
  s.*,
  m.nom AS magasin_nom,
  resp.nom AS responsable_nom,
  resp.prenom AS responsable_prenom,
  CASE
    WHEN resp.id IS NOT NULL
    THEN UPPER(LEFT(COALESCE(resp.prenom, ''), 1) || LEFT(COALESCE(resp.nom, ''), 1))
    ELSE NULL
  END AS responsable_initiales,
  creator.nom AS created_by_nom,
  creator.prenom AS created_by_prenom,
  (
    SELECT COUNT(*) FROM public.suivi_activite a
    WHERE a.suivi_id = s.id AND a.type = 'comment'
  ) AS nb_commentaires
FROM public.suivi s
LEFT JOIN public.magasins m     ON m.id  = s.magasin_id
LEFT JOIN public.profiles resp  ON resp.id = s.responsable_id
LEFT JOIN public.profiles creator ON creator.id = s.created_by;

COMMENT ON VIEW public.v_suivi IS 'Suivi enrichi avec magasin, responsable (noms + initiales), créateur, nb commentaires.';

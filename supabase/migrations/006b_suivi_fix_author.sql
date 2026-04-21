-- ============================================================
-- Migration 006b — fix : fallback 'Système' quand auth.uid() est NULL
-- ============================================================
-- Contexte : dans le SQL Editor / via service_role, auth.uid() renvoie NULL.
-- Sans ce fallback, author_name restait NULL dans suivi_activite pour tous
-- les changements d'état faits hors session user (hotfix, maintenance).
-- En usage normal (via l'app Next.js avec session user), rien ne change.
-- ============================================================

CREATE OR REPLACE FUNCTION public.suivi_log_changes()
RETURNS TRIGGER AS $$
DECLARE
  v_author_id   UUID;
  v_author_name TEXT;
BEGIN
  v_author_id := auth.uid();
  v_author_name := COALESCE(
    (SELECT NULLIF(TRIM(CONCAT(prenom, ' ', nom)), '')
       FROM public.profiles
       WHERE id = v_author_id),
    'Système'
  );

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


-- Même traitement par cohérence sur le trigger de création
-- (bénin — NEW.created_by est normalement rempli, mais sécurise les scripts)
CREATE OR REPLACE FUNCTION public.suivi_log_created()
RETURNS TRIGGER AS $$
DECLARE
  v_author_name TEXT;
BEGIN
  v_author_name := COALESCE(
    (SELECT NULLIF(TRIM(CONCAT(prenom, ' ', nom)), '')
       FROM public.profiles
       WHERE id = NEW.created_by),
    'Système'
  );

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

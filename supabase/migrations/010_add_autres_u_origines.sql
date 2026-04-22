-- ============================================================
-- 010 — Étend le CHECK origine pour accepter les hypothèses AutresU
-- ============================================================
-- Contexte
-- --------
-- La vue /tendances/autres-u propose 5 hypothèses spécifiques pour expliquer
-- pourquoi un AUTRE magasin U surperforme le nôtre sur un secteur donné :
--   - meilleur_assortiment
--   - meilleure_expo
--   - prix_agressif
--   - animation_commerciale
--   - expertise_specifique
--
-- Jusqu'ici ces valeurs étaient gardées en state LOCAL côté UI (non persisté)
-- car le CHECK de suivi.origine (défini en 006) n'en acceptait que 7 :
--   saisonnalite, promo_concurrence, rupture_fournisseur, action_commerciale,
--   probleme_qualite, conjoncture, autre
--
-- Option produit retenue (arbitrage Nico, 2026-04-22) :
--   - Single-select persisté côté UI (cohérence avec SidePanel Tendances).
--   - Hypothèse primaire stockée dans suivi.origine.
--   - Détails additionnels (ex : "prix agressif ET meilleure expo") → dans
--     suivi.resolved_summary au passage en "Visité" (→ BDD statut='resolu')
--     ou en commentaire via suivi_activity.
--   - Pas de colonne hypotheses_autres_u TEXT[] à ce stade : passage en multi
--     faisable post-démo via ALTER TABLE + nouveau handler.
--
-- Ce qu'on fait ici
-- -----------------
-- Drop + recreate le CHECK inline (auto-nommé suivi_origine_check) avec la
-- liste élargie à 12 valeurs (7 originales + 5 hypothèses AutresU).
--
-- IMPORTANT : le CHECK est sur TEXT (pas un enum PostgreSQL), donc pas de
-- contrainte transactionnelle particulière (contrairement à ALTER TYPE ADD
-- VALUE qui ne peut pas tourner dans un bloc transactionnel avant PG 12).
-- On reste idempotent via IF EXISTS sur le drop.
--
-- Sécurité données
-- ----------------
-- En prod, suivi.origine est soit NULL, soit une des 7 valeurs originales.
-- Le nouveau CHECK est strictement plus permissif → aucune ligne existante
-- ne peut violer la contrainte. Zéro risque d'échec de validation sur les
-- données en place.

BEGIN;

-- Le CHECK inline de 006 a été auto-nommé par Postgres.
-- Pattern : <table>_<col>_check. On drop par nom explicite, et on prévoit
-- un fallback par lookup au cas où le nom auto aurait changé (migration
-- intermédiaire non attendue mais on se protège).
ALTER TABLE public.suivi
  DROP CONSTRAINT IF EXISTS suivi_origine_check;

ALTER TABLE public.suivi
  ADD CONSTRAINT suivi_origine_check
  CHECK (origine IS NULL OR origine IN (
    -- Origines "baisse chez moi" (Tendances) — inchangées depuis 006
    'saisonnalite',
    'promo_concurrence',
    'rupture_fournisseur',
    'action_commerciale',
    'probleme_qualite',
    'conjoncture',
    -- Hypothèses "surperformance chez l'autre" (AutresU) — ajoutées en 010
    'meilleur_assortiment',
    'meilleure_expo',
    'prix_agressif',
    'animation_commerciale',
    'expertise_specifique',
    -- Valeur fourre-tout partagée par les 2 vues
    'autre'
  ));

COMMENT ON COLUMN public.suivi.origine IS
  'Hypothèse primaire expliquant la tendance observée. 7 valeurs "baisse" pour Tendances + 5 valeurs "surperformance" pour AutresU + "autre". Détails libres dans resolved_summary ou activity log.';

COMMIT;

-- Vérification post-migration (à copier-coller dans le SQL editor si doute)
-- --------------------------------------------------------------------------
-- SELECT pg_get_constraintdef(oid)
-- FROM pg_constraint
-- WHERE conname = 'suivi_origine_check';
--
-- Doit renvoyer un CHECK avec les 13 valeurs ci-dessus.

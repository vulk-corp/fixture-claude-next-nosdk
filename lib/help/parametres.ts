import type { KpiDef, PageGuide } from "./types";

/**
 * Aide contextuelle de la page Paramètres (seuils d'alerte).
 *
 * Les seuils sont stockés dans la table `seuils` (Supabase) et impactent
 * directement les calculs Tendances / Autres U / Dashboard (KPI counts).
 */

export const PARAMETRES_KPIS = {
  seuilZCourt: {
    title: "Seuil Z — Signal Court",
    definition:
      "Sensibilité de détection des anomalies récentes. Plus la valeur est haute, moins de signaux remontent.",
    formula: `Une famille est en signal court si :
  |z| > seuil_z_court
Z-score = (evol − moy_famille) / écart-type_famille`,
    example: "Seuil = 2,0 → seules les anomalies à plus de 2 écarts-types remontent.",
    retenir: "Trop bas (< 1,5) = bruit. Trop haut (> 2,5) = on rate des alertes utiles.",
  },

  seuilZLong: {
    title: "Seuil Z — Signal Long",
    definition: "Idem signal court, mais appliqué pour la promotion en signal long.",
    formula: `Une famille passe en signal long si :
  |z| > seuil_z_long  ET  durée ≥ seuil_durée_long`,
    example: "Seuil long = 1,5 (plus permissif que court) → on capture les anomalies installées même si moins fortes.",
    retenir: "Souvent < seuil court : un signal qui dure n'a pas besoin d'être aussi fort pour être vrai.",
  },

  seuilDureeLong: {
    title: "Seuil de durée Long",
    definition: "Nombre de semaines consécutives au-delà desquelles un signal court bascule en signal long.",
    formula: `Si streak ≥ seuil_durée_long ET |z| > seuil_z_long → signal long`,
    example: "Seuil = 4 → après 4 sem. consécutives, le signal devient long.",
    retenir: "3 = sensible (alerte vite installée). 5 = patient (attend confirmation).",
  },

  seuilStreakOrange: {
    title: "Seuil orange (Durée)",
    definition: "Nombre de semaines à partir duquel le badge Durée passe en orange.",
    formula: `Couleur badge :
  vert   : streak ≤ seuil_orange
  orange : seuil_orange < streak ≤ seuil_rouge
  rouge  : streak > seuil_rouge`,
    example: "Orange = 2 sem. → un signal sur 2-3 sem. apparaît en orange dans les tableaux.",
    retenir: "Le signal d'attention visuel pour le directeur. Mets-le là où tu veux qu'il s'arrête.",
  },

  seuilStreakRouge: {
    title: "Seuil rouge (Durée)",
    definition: "Nombre de semaines à partir duquel le badge Durée passe en rouge (avec flamme 🔥).",
    formula: `Couleur badge :
  rouge : streak > seuil_rouge`,
    example: "Rouge = 4 sem. → tout signal de 4+ sem. apparaît en rouge.",
    retenir:
      "Le seuil au-delà duquel on considère que c'est structurel et qu'il faut un plan d'action.",
  },
} satisfies Record<string, KpiDef>;

export type ParametresKpiKey = keyof typeof PARAMETRES_KPIS;

export const PARAMETRES_GUIDE: PageGuide = {
  titre: "Paramètres",
  objectif:
    "Calibrer la sensibilité du moteur de détection des anomalies. Définir à partir de quel niveau d'écart on parle de tendance, et à partir de quelle durée on parle de signal installé.",
  termes: [
    { tag: "Z-score", def: "Distance à la moyenne en écarts-types. Mesure standardisée de l'anomalie." },
    { tag: "Signal court", def: "Anomalie récente : |z| > seuil_court ET durée < seuil_long." },
    { tag: "Signal long", def: "Anomalie installée : |z| > seuil_long ET durée ≥ seuil_long." },
    { tag: "Streak", def: "Semaines consécutives où le signal reste actif." },
    { tag: "Calibrage", def: "Réglage des seuils selon ton appétit pour l'alerte (sensible vs patient)." },
  ],
  quandAgir: [
    {
      trigger: "Trop d'alertes remontent dans Tendances (bruit)",
      action: "Augmenter le seuil Z court de 0,2-0,5. Tester en preprod avant validation.",
    },
    {
      trigger: "Des anomalies évidentes ne remontent pas",
      action: "Diminuer le seuil Z court de 0,2-0,5. Vérifier les exemples connus.",
    },
    {
      trigger: "Changement de saisonnalité ou de gamme important",
      action: "Recalibrer après 4-6 semaines de nouvelle saison pour stabiliser les distributions.",
    },
  ],
};

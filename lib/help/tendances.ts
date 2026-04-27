import type { KpiDef, PageGuide } from "./types";

/**
 * Aide contextuelle de la page Tendances > Nos magasins.
 *
 * Le calcul des signaux et streaks vit dans `lib/data/tendancesCalculations.ts`.
 * Les seuils Z et durée sont configurables dans Paramètres (table `seuils`).
 */

export const TENDANCES_KPIS = {
  tendancesCourtes: {
    title: "Tendances Courtes",
    definition:
      "Anomalies détectées sur la semaine courante (signal récent), filtrées par les seuils Z-score paramétrés.",
    formula: `Pour chaque (magasin, secteur, famille) :
  evol = (CA 2026 − CA 2025) / CA 2025
  z    = (evol − moy_famille) / écart-type_famille
Signal court si |z| > seuil_court  ET  durée < seuil_durée_long`,
    example:
      "Famille « Frais LS » chez VAUCRESSON : −9% vs A-1, famille à +2% sur le groupement → z = −2,1, signal court (1 semaine).",
    retenir:
      "Signal récent = action rapide possible. Vérifier promo concurrente, rupture, mise en avant.",
  },

  tendancesLongues: {
    title: "Tendances Longues",
    definition:
      "Anomalies installées depuis plusieurs semaines consécutives. Indique un problème structurel et non un accident.",
    formula: `Signal long si :
  signal court actif  ET  durée ≥ seuil_durée_long (paramétrable)
Cumul de semaines consécutives où la même (mag × famille) reste anormale.`,
    example:
      "Famille « Boucherie » chez SAVIGNY : signal court depuis 5 semaines d'affilée → bascule en signal long.",
    retenir: "Long = structurel : nécessite un plan d'action formel, pas une simple action ponctuelle.",
  },

  // ─── Colonnes tableau ─────────────────────────────────────────────────────
  colSignal: {
    title: "Signal",
    definition: "Type de tendance détectée : Courte (récente) ou Longue (installée).",
    formula: `Courte : |z| > seuil  ET  durée < seuil_long
Longue : |z| > seuil  ET  durée ≥ seuil_long
Seuils paramétrables dans Paramètres → Seuils d'alerte.`,
    example: "Famille « Liquides » chez POTTIER : z = −2,4, durée 2 semaines → Courte.",
    retenir: "Courtes = à traiter vite. Longues = à comprendre en profondeur.",
  },

  colDuree: {
    title: "Durée",
    definition: "Semaines consécutives où le signal reste actif sur le même couple (magasin × famille).",
    formula: `streak = 1
pour chaque S-1, S-2, … :
  si signal_actif(S-i) sur même (mag, famille) : streak += 1
  sinon : stop`,
    example: "POTTIER × « Bazar » : 4 sem. d'affilée → streak = 4 → bascule en signal long.",
    retenir:
      "Couleur : vert ≤ 1 sem., orange 2-3 sem., rouge ≥ 4 sem. Au-delà de 4 = action prioritaire.",
  },

  colEcartGroupe: {
    title: "Écart groupe (en points)",
    definition:
      "Écart en points entre l'évolution du couple (magasin × famille) et la moyenne de la même famille sur tout le groupement.",
    formula: `Δ pts = (evol_mag_famille − moy_famille_groupement) × 100`,
    example:
      "« Liquides » chez POTTIER : −11% vs +1,8% sur le groupement → écart = −12,8 pts.",
    retenir:
      "Plus l'écart est grand, plus l'anomalie est spécifique au magasin (et non un effet famille).",
  },
} satisfies Record<string, KpiDef>;

export type TendancesKpiKey = keyof typeof TENDANCES_KPIS;

export const TENDANCES_GUIDE: PageGuide = {
  titre: "Tendances · Nos magasins",
  objectif:
    "Détecter les anomalies de CA par couple (magasin × famille) sur tes magasins, distinguer accident ponctuel et tendance installée, et créer des suivis pour traiter.",
  termes: [
    { tag: "Signal court", def: "Anomalie récente (< seuil de durée long)." },
    { tag: "Signal long", def: "Anomalie installée (≥ seuil de durée long)." },
    { tag: "Z-score", def: "Distance à la moyenne, en écarts-types. |z| > 2 = anomalie statistique." },
    { tag: "Streak", def: "Nombre de semaines consécutives où le signal reste actif." },
    { tag: "Écart groupe", def: "Différence entre le magasin et la moyenne de la famille sur le groupement." },
  ],
  quandAgir: [
    {
      trigger: "Signal court avec écart groupe > 5 pts",
      action: "Action rapide : check promo concurrente, rupture, mise en avant. Créer un suivi.",
    },
    {
      trigger: "Signal long sur ≥ 4 semaines",
      action: "Plan d'action formel + visite terrain. Cibler la cause structurelle.",
    },
    {
      trigger: "Plusieurs familles d'un même magasin en signal",
      action: "Problème transversal magasin (manageur, fréquentation, travaux). Voir directeur magasin.",
    },
  ],
};

import type { KpiDef, PageGuide } from "./types";

/**
 * Aide contextuelle de la page Tendances > Autres U.
 *
 * Benchmark externe : on compare des supermarchés U **hors groupement Sageau**
 * à la distribution des familles du groupement, pour repérer des bonnes pratiques.
 */

export const AUTRES_U_KPIS = {
  surperformances: {
    title: "Surperformances",
    definition:
      "Performances anormalement bonnes détectées chez les Autres U vs la distribution des familles du groupement.",
    formula: `Pour chaque (mag. externe, famille) :
  evol = (CA 2026 − CA 2025) / CA 2025
  z = (evol − moy_famille_Sageau) / écart-type_famille_Sageau
Surperformance si z > 2`,
    example:
      "Famille « Bio » chez SUPER U PARIS CUSTINE : +22% vs +3% sur le groupement → z = +2,7 → surperformance.",
    retenir:
      "Source d'idées, pas de stress. Identifier ce qui marche dehors pour le tester chez nous.",
  },

  // ─── Colonnes tableau (mêmes que Tendances mais sur scope externe) ──────
  colSignal: {
    title: "Signal",
    definition: "Type de signal : Courte (récente) ou Longue (installée), comparé au groupement.",
    formula: `Courte : |z| > seuil  ET  durée < seuil_long
Longue : |z| > seuil  ET  durée ≥ seuil_long
Z-score calculé contre la distribution des familles SAGEAU.`,
    example: "Famille « Surgelés » chez U EXPRESS LA ROCHELLE : z = +2,5, durée 3 sem. → Courte.",
    retenir: "Lire avec hauteur : on regarde si une famille décroche/surperforme par rapport au nôtre.",
  },

  colDuree: {
    title: "Durée",
    definition: "Semaines consécutives où le signal reste actif sur le même couple externe.",
    formula: `streak = 1
pour chaque S-1, S-2, … :
  si signal_actif(S-i) sur même (mag externe, famille) : streak += 1
  sinon : stop`,
    example: "SUPER U CUSTINE × « Bio » : 6 sem. en surperformance → streak = 6.",
    retenir:
      "Une surperformance qui dure = pratique installée. Vaut une visite ou un appel au directeur.",
  },

  colEcartGroupe: {
    title: "Écart groupe (en points)",
    definition:
      "Écart en points entre l'évolution de la famille chez l'autre U et la moyenne de la même famille sur le groupement Sageau.",
    formula: `Δ pts = (evol_famille_externe − moy_famille_groupement) × 100`,
    example: "« Bio » chez CUSTINE : +22% vs +3% sur Sageau → écart = +19 pts.",
    retenir:
      "Filtre tes signaux : un écart faible = bruit, un écart > 10 pts = pratique notable.",
  },
} satisfies Record<string, KpiDef>;

export type AutresUKpiKey = keyof typeof AUTRES_U_KPIS;

export const AUTRES_U_GUIDE: PageGuide = {
  titre: "Tendances · Autres U",
  objectif:
    "Identifier les supermarchés U externes au groupement qui surperforment ou sous-performent sur certaines familles, pour s'inspirer des bonnes pratiques ou anticiper des risques sectoriels.",
  termes: [
    { tag: "Autres U", def: "Supermarchés U hors groupement Sageau (benchmark externe)." },
    { tag: "Surperformance", def: "z > +2 : la famille fait nettement mieux que la moyenne du groupement." },
    { tag: "Sous-performance", def: "z < −2 : la famille décroche significativement de la moyenne du groupement." },
    { tag: "Vue Rayons", def: "Agrégation par secteur/famille pour repérer les rayons en mouvement." },
    { tag: "Hors scope", def: "Pas de filtre directeur ici : tu vois tout le benchmark, par design." },
  ],
  quandAgir: [
    {
      trigger: "Surperformance > 4 sem. sur une famille",
      action: "Comprendre la pratique : promo, gamme, mise en avant. La tester chez nous.",
    },
    {
      trigger: "Sous-performance généralisée d'une famille (plusieurs Autres U)",
      action: "Risque sectoriel (saisonnalité, événement marché). Anticiper notre exposition.",
    },
    {
      trigger: "Surperformance ponctuelle (1 sem.)",
      action: "Note mais ne sur-interprète pas. Attendre confirmation sur la suite.",
    },
  ],
};

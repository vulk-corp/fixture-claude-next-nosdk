import type { KpiDef, PageGuide } from "./types";

/**
 * Aide contextuelle de la page Dashboard.
 *
 * Source unique consommée par :
 *   - app/(app)/dashboard/page.tsx           → bouton Guide
 *   - components/dashboard/KpiCard.tsx       → tooltips KPI
 *   - components/dashboard/CaGroupement.tsx  → tooltips bloc CA
 *   - components/dashboard/MagasinsTable.tsx → tooltips colonnes
 *
 * Si tu modifies une formule dans `lib/data/calculations.ts`, mets à jour
 * la section `formula` du KPI correspondant ici.
 */

export const DASHBOARD_KPIS = {
  // ─── KPI cards ──────────────────────────────────────────────────────────────
  tendancesBaisse: {
    title: "Tendances à la baisse",
    definition:
      "Couples (magasin × famille) en chute anormale vs A-1, au-delà de l'évolution moyenne de la famille sur le groupement.",
    formula: `Pour chaque (magasin, secteur, famille) :
  evol = (CA 2026 − CA 2025) / CA 2025
  z    = (evol − moy_famille) / écart-type_famille
Compté si : |z| > 2  ET  CA en jeu < 0  ET  pas flaggé en S-1`,
    example:
      "Famille « Liquides » chez LE CHESNAY POTTIER : −11% vs A-1, famille à +1,8% sur le groupement → z = −2,4 → 1 tendance.",
    retenir:
      "Ne compte QUE les nouvelles alertes de la semaine. Pour les alertes installées → page Tendances.",
  },

  tachesSuivies: {
    title: "Tâches suivies",
    definition: "Actions ouvertes dans le module Suivi sur tes magasins.",
    formula: `COUNT(suivis)
  WHERE statut IN ('en_attente','en_cours')
    AND magasin ∈ {magasins du user}`,
    example:
      "VAUCRESSON 2 + LE PORT MARLY 3 + LE CHESNAY POTTIER 1 = 6 actions. Les suivis « Résolu » ne sont plus comptés.",
    retenir:
      "Un chiffre qui monte ≠ mauvais : on agit. Le vrai signal, c'est l'âge moyen des tâches.",
  },

  benchmarkAutresU: {
    title: "Benchmark Autres U",
    definition:
      "Performances remarquables détectées chez les supermarchés U externes, mesurées contre les familles du groupement.",
    formula: `Pour chaque (mag. externe, famille) :
  evol_ext = (CA 2026 − CA 2025) / CA 2025
  z = (evol_ext − moy_famille_Sageau) / écart-type_famille_Sageau
Compté si |z| > 2`,
    example:
      "Famille « Bio » chez SUPER U PARIS CUSTINE : +22% vs +3% sur le groupement → z = +2,7 → 1 perf notable.",
    retenir: "Jamais scopé par magasin : c'est une source d'idées, pas un périmètre d'action.",
  },

  // ─── CA Groupement ──────────────────────────────────────────────────────────
  caGroupement: {
    title: "CA Groupement",
    definition: "CA HT total des supermarchés du groupement Sageau sur la semaine.",
    formula: `CA Groupement S = Σ CA(magasin, S)
  pour magasin ∈ MAGASINS_SAGEAU`,
    example: "S17 : VAUCRESSON 612 K€ + POTTIER 534 K€ + PORT MARLY 478 K€ + … = 5,42 M€.",
    retenir:
      "Toujours comparer à A-1, jamais à la semaine précédente (saisonnalité, jours fériés).",
  },

  deltaA1: {
    title: "Écart vs même semaine A-1",
    definition: "Écart € / % entre CA de la semaine et CA de la même semaine A-1.",
    formula: `Δ€ = CA(S, 2026) − CA(S, 2025)
Δ% = Δ€ / CA(S, 2025)`,
    example: "S17 2026 : 5,42 M€. S17 2025 : 5,21 M€. Écart = +212 K€ / +4,1%.",
    retenir:
      "+4% régulier = bon. +10% isolé = souvent un décalage de jour férié, vérifier la sparkline.",
  },

  sparkline: {
    title: "Évolution vs A-1 — 8 semaines",
    definition: "Évolution hebdo vs A-1 sur 8 semaines. Vert = +, rouge = −, hauteur = amplitude.",
    formula: `Pour chaque semaine S :
  evol(S) = (CA_grp 2026 − CA_grp 2025) / CA_grp 2025
Hauteur = amplitude relative au max de la fenêtre.`,
    example: "6 semaines vertes, 2 rouges (S11, S14). Tendance ascendante, S17 au plus haut.",
    retenir: "3 rouges d'affilée = structurel. 1 isolée = accident.",
  },

  // ─── Colonnes tableau ───────────────────────────────────────────────────────
  colCaSem: {
    title: "CA sem.",
    definition: "CA TTC du magasin sur la semaine, somme de toutes les familles.",
    formula: "CA(magasin, S) = Σ CA(magasin, S, famille)",
    example: "VAUCRESSON S17 : 612 K€.",
    retenir: "Comparer à A-1, jamais à la semaine précédente.",
  },

  colVsA1: {
    title: "vs A-1",
    definition: "Écart € entre CA du magasin cette semaine et CA même semaine A-1.",
    formula: "Δ€ = CA(magasin, S, 2026) − CA(magasin, S, 2025)",
    example: "VAUCRESSON : 612 − 594 = +18 K€. SAVIGNY : 421 − 445 = −24 K€.",
    retenir: "Vert = progresse en absolu. Ne dit rien du relatif → lire aussi vs Groupe.",
  },

  colVsGroupe: {
    title: "vs Groupe (en points)",
    definition:
      "Écart en points entre l'évolution du magasin et celle du groupement. Un magasin peut progresser (+1%) mais décrocher (−3 pts si le groupe fait +4%).",
    formula: `evol_mag = (CA_mag 2026 − CA_mag 2025) / CA_mag 2025
evol_grp = (CA_grp 2026 − CA_grp 2025) / CA_grp 2025
Δ pts    = (evol_mag − evol_grp) × 100`,
    example:
      "LE PORT MARLY : +1,5% vs groupe à +4,1% → −2,6 pts. Progresse, mais moins que ses pairs.",
    retenir: "LA colonne de pilotage : rouge ici = décrochage, même si vs A-1 est positif.",
  },

  colStatut: {
    title: "Statut (quadrant)",
    definition:
      "4 statuts croisant vs A-1 (absolu) et vs Groupe (relatif). Dicte la priorité d'action.",
    formula: `q1 « En forme »     : evol_mag > 0  ET  evol_mag > evol_grp
q2 « À surveiller »  : evol_mag > 0  ET  evol_mag ≤ evol_grp
q3 « À accompagner » : evol_mag ≤ 0  ET  evol_mag > evol_grp
q4 « À redresser »   : evol_mag ≤ 0  ET  evol_mag ≤ evol_grp`,
    example:
      "VAUCRESSON : +3,0% vs groupe à +4,1% → positif mais < groupe → « À surveiller ». SAVIGNY : −5,1% → « À redresser ».",
    retenir: "Priorité : q4 (rouge) puis q3 (orange). Le tableau est déjà trié dans cet ordre.",
  },

  colDuree: {
    title: "Durée (streak)",
    definition: "Semaines consécutives dans le même statut. Distingue accident et tendance installée.",
    formula: `streak = 1
pour chaque S-1, S-2, … :
  si statut(S-i) == statut(S) : streak += 1
  sinon : stop`,
    example: "SAVIGNY « À redresser » depuis S14 → 🔥 4 sem. > 3 avec 🔥 = structurel.",
    retenir: "1 sem. = surveiller. 3+ sem. = visite terrain + plan d'action formel.",
  },

  colActivite: {
    title: "Activité",
    definition:
      "3 compteurs : suivis actifs, tendances courtes (1-3 sem.), tendances longues (≥ 4 sem.).",
    formula: `🔖 suivis = COUNT(suivis WHERE statut IN ('en_attente','en_cours') AND magasin=X)
📉 court  = tendances détectées sur 1–3 semaines
📉 long   = tendances installées depuis > 4 semaines`,
    example: "SAVIGNY : 🔖 0 · 📉 3 court · 📉 1 long → signaux là, aucune action → créer un suivi.",
    retenir: "Beaucoup de 📉 avec 🔖 = 0 : signaux non traités, drapeau rouge.",
  },
} satisfies Record<string, KpiDef>;

export type DashboardKpiKey = keyof typeof DASHBOARD_KPIS;

export const DASHBOARD_GUIDE: PageGuide = {
  titre: "Tableau de bord",
  objectif:
    "Vision hebdo du groupement en un écran : qui performe, qui décroche, où sont les actions. En 30 secondes, savoir si la semaine est propre ou s'il faut creuser.",
  termes: [
    { tag: "Sageau", def: "Le groupement de 10 supermarchés que tu pilotes." },
    { tag: "Autres U", def: "Supermarchés U externes, utilisés comme benchmark." },
    { tag: "vs A-1", def: "Comparaison à la même semaine A-1 (neutralise la saisonnalité)." },
    { tag: "vs Groupe", def: "Écart du magasin par rapport à la moyenne du groupement." },
    { tag: "Quadrant", def: "4 statuts : En forme / À surveiller / À accompagner / À redresser." },
  ],
  quandAgir: [
    {
      trigger: "Tendances à la baisse ≥ 3",
      action:
        "Page Tendances → filtrer mes magasins → créer un suivi par alerte nouvelle.",
    },
    {
      trigger: "Un magasin « À redresser » depuis ≥ 3 semaines",
      action: "Visite terrain + plan d'action la semaine suivante. Ne pas laisser traîner.",
    },
    {
      trigger: "Groupe vs A-1 ≤ 0% deux semaines d'affilée",
      action: "Point d'équipe : saisonnalité, promos concurrentes, calendrier.",
    },
  ],
};

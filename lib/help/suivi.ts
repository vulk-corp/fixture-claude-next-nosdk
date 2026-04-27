import type { KpiDef, PageGuide } from "./types";

/**
 * Aide contextuelle de la page Suivi.
 *
 * Workflow : tendance détectée → suivi créé → assigné → résolu/archivé.
 * Statuts : 'en_attente' (nouveau, pas encore traité) → 'en_cours' (en action) → 'resolu' (clôturé).
 */

export const SUIVI_KPIS = {
  enAttente: {
    title: "En attente",
    definition: "Suivis créés mais pas encore pris en charge par un responsable.",
    formula: `COUNT(suivis WHERE statut = 'en_attente')`,
    example: "5 suivis créés cette semaine sur des tendances baisse, aucun n'a encore d'action.",
    retenir: "Goulot prioritaire : un suivi en attente > 7 jours est un signal de saturation.",
  },

  enCours: {
    title: "En cours",
    definition: "Suivis assignés et en cours de traitement.",
    formula: `COUNT(suivis WHERE statut = 'en_cours')`,
    example: "3 suivis en cours, dont 1 chez VAUCRESSON sur la famille Bio.",
    retenir: "À surveiller : un suivi en cours sans mise à jour > 14 jours signale un blocage.",
  },

  resolu: {
    title: "Résolu",
    definition: "Suivis clôturés sur la période. La tendance peut être revenue à la normale ou avoir été acceptée.",
    formula: `COUNT(suivis WHERE statut = 'resolu')`,
    example: "12 suivis résolus ce mois, 8 par retour à la normale, 4 par acceptation.",
    retenir: "Volume de résolutions = tempo de l'équipe. Stable c'est sain, en chute = à creuser.",
  },

  // ─── Colonnes tableau ───────────────────────────────────────────────────
  colSignal: {
    title: "Signal",
    definition: "Type d'anomalie qui a déclenché le suivi (Courte ou Longue à la création).",
    formula: "Hérité du moteur de détection au moment de la création du suivi.",
    example: "Suivi créé sur « Bazar » chez POTTIER, signal était Long (4 sem.) à la création.",
    retenir:
      "Un signal long en suivi = priorité forte. Un signal court = action rapide possible.",
  },

  colDuree: {
    title: "Durée du signal",
    definition: "Semaines consécutives où l'anomalie était présente au moment de la création.",
    formula: "Streak hérité au moment de la création. Ne se met PAS à jour automatiquement.",
    example: "Suivi créé en S15 sur 4 sem. de signal → durée = 4 sem.",
    retenir: "Indicateur historique : la situation a pu changer depuis. Vérifier sur Tendances.",
  },

  colStatut: {
    title: "Statut",
    definition: "Étape du workflow : en attente, en cours, résolu.",
    formula: `'en_attente' : créé, pas encore pris
'en_cours'   : assigné, action en cours
'resolu'     : clôturé (revenu normal OU accepté)`,
    example: "Cliquer sur le badge fait défiler les statuts. Résolu = sortie de la liste active.",
    retenir: "Pas de statut « ignoré ». Si un suivi est non pertinent → résolu avec note.",
  },

  colResponsable: {
    title: "Responsable",
    definition: "Utilisateur affecté à la résolution du suivi (avatar + initiales).",
    formula: `responsable_user_id (FK profiles)
Initiales calculées depuis profil (prenom + nom) ou email.`,
    example: "« NV » sur le suivi POTTIER × Bazar = Nico Venet.",
    retenir: "Un suivi sans responsable > 7 jours = à attribuer en réunion d'équipe.",
  },
} satisfies Record<string, KpiDef>;

export type SuiviKpiKey = keyof typeof SUIVI_KPIS;

export const SUIVI_GUIDE: PageGuide = {
  titre: "Suivi",
  objectif:
    "Centraliser et piloter les actions ouvertes sur les anomalies de CA. Du statut « En attente » jusqu'à la résolution.",
  termes: [
    { tag: "Suivi", def: "Action ouverte sur un couple (magasin × famille) en anomalie." },
    { tag: "En attente", def: "Suivi créé, pas encore pris en charge." },
    { tag: "En cours", def: "Suivi avec un responsable assigné, action en cours." },
    { tag: "Résolu", def: "Suivi clôturé. Tendance revenue normale OU acceptée." },
    { tag: "Responsable", def: "Utilisateur en charge de l'action (1 par suivi)." },
  ],
  quandAgir: [
    {
      trigger: "Un suivi « En attente » > 7 jours",
      action: "Réunion d'équipe : assigner ou requalifier. Ne pas laisser dormir.",
    },
    {
      trigger: "Un suivi « En cours » sans modif > 14 jours",
      action: "Demander point au responsable : blocage, besoin d'arbitrage ?",
    },
    {
      trigger: "Volume de résolutions en chute (vs mois précédent)",
      action:
        "Vérifier la charge équipe ou si on traite encore les bons sujets. Risque de désengagement.",
    },
  ],
};

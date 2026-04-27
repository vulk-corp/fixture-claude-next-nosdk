import type { KpiDef, PageGuide } from "./types";

/**
 * Aide contextuelle de la page Administration > Gestion des utilisateurs.
 */

export const ADMIN_USERS_KPIS = {
  utilisateursActifs: {
    title: "Utilisateurs actifs",
    definition: "Comptes avec au moins une connexion enregistrée et statut actif.",
    formula: `COUNT(profiles WHERE actif = true AND last_sign_in_at IS NOT NULL)`,
    example: "8 directeurs + 2 admins + 1 uploader = 11 utilisateurs actifs.",
    retenir:
      "C'est le compteur d'usage réel. Un compte créé mais jamais connecté n'est pas compté ici.",
  },

  invitationsEnAttente: {
    title: "Invitations en attente",
    definition:
      "Utilisateurs invités qui ne se sont pas encore connectés une première fois.",
    formula: `COUNT(profiles WHERE invited_at IS NOT NULL AND last_sign_in_at IS NULL)`,
    example: "2 invitations envoyées la semaine dernière, 0 connexion → 2 en attente.",
    retenir:
      "Au-delà de 7 jours sans connexion, relancer (ou renvoyer le lien d'invitation).",
  },

  utilisateursInactifs: {
    title: "Utilisateurs inactifs",
    definition: "Comptes désactivés (soft-delete) — ils ne peuvent plus se connecter.",
    formula: `COUNT(profiles WHERE actif = false)`,
    example: "1 ancien directeur dont le compte a été désactivé après son départ.",
    retenir:
      "Conserve l'historique de leurs actions. Préfère désactiver à supprimer.",
  },
} satisfies Record<string, KpiDef>;

export type AdminUsersKpiKey = keyof typeof ADMIN_USERS_KPIS;

export const ADMIN_USERS_GUIDE: PageGuide = {
  titre: "Gestion des utilisateurs",
  objectif:
    "Gérer les comptes, leurs droits (admin/directeur/uploader) et leur affectation aux magasins. Inviter, désactiver, requalifier.",
  termes: [
    { tag: "admin", def: "Accès complet à toutes les pages et tous les magasins." },
    { tag: "directeur", def: "Accès limité à ses magasins (scope user_magasins)." },
    { tag: "uploader", def: "Accès uniquement à l'import des données. Pas de Dashboard ni Tendances." },
    {
      tag: "user_magasins",
      def: "Table de jointure : définit quels magasins voit un directeur (RLS).",
    },
    { tag: "invited_at", def: "Timestamp de l'invitation. Pas de last_sign_in_at = en attente." },
  ],
  quandAgir: [
    {
      trigger: "Nouvel arrivant dans l'équipe",
      action: "Inviter avec le bon rôle + assigner ses magasins (pour directeur).",
    },
    {
      trigger: "Invitation > 7 jours sans connexion",
      action: "Relancer par email ou renvoyer le lien d'invitation.",
    },
    {
      trigger: "Départ d'un utilisateur",
      action: "Désactiver (actif = false). NE PAS supprimer : on garde l'historique de ses actions.",
    },
  ],
};

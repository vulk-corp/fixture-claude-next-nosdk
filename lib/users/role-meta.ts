// Métadonnées centralisées des rôles utilisateurs.
// Source unique pour les modales d'invitation/édition et le badge dans UserTable.

import type { Role } from "@/lib/types/database";

export interface RoleMeta {
  label: string;        // libellé court (badge, bouton)
  description: string;  // texte d'aide sous le bouton dans les modales
  badgeColors: string;  // classes Tailwind pour le badge dans UserTable
}

export const ROLE_META: Record<Role, RoleMeta> = {
  directeur: {
    label: "Directeur",
    description: "Accès magasins affectés",
    badgeColors: "bg-blue-50 text-blue-700",
  },
  admin: {
    label: "Admin",
    description: "Accès complet",
    badgeColors: "bg-brand-light text-brand-dark",
  },
  uploader: {
    label: "Opérateur d'import",
    description: "Import hebdomadaire CA",
    badgeColors: "bg-purple-50 text-purple-700",
  },
};

// Ordre d'affichage des rôles dans les modales (boutons de sélection)
export const ROLE_ORDER: Role[] = ["directeur", "admin", "uploader"];

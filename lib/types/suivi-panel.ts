// Types partagés pour le SidePanel de suivi (client + server actions).
//
// Ces types ne peuvent pas vivre dans app/actions/suivi.ts car ce fichier
// est en "use server" et Next.js 15 exige que toutes ses exports soient
// des fonctions async. Extrait ici pour être importable côté client.

import type { SuiviStatut, SuiviOrigine, Role } from "@/lib/types/database";

/**
 * Détail d'un suivi enrichi pour le SidePanel.
 * Retourné par getSuivi(suiviId).
 */
export interface SuiviDetail {
  id: string;
  magasin_id: string;
  statut: SuiviStatut;
  origine: SuiviOrigine | null;
  resolved_summary: string | null;
  responsable: {
    id: string;
    prenom: string | null;
    nom: string | null;
    initiales: string;
  } | null;
}

/**
 * User lié à un magasin, utilisé pour alimenter le dropdown Responsable.
 * Retourné par listMagasinUsers(magasinId).
 */
export interface MagasinUser {
  id: string;
  nom: string | null;
  prenom: string | null;
  initiales: string;
  role: Role;
}

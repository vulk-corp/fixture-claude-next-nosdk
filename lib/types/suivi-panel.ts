// Types partagés pour le SidePanel de suivi (client + server actions).
//
// Ces types ne peuvent pas vivre dans app/actions/suivi.ts car ce fichier
// est en "use server" et Next.js 15 exige que toutes ses exports soient
// des fonctions async. Extrait ici pour être importable côté client.

import type { SuiviStatut, SuiviOrigine, Role } from "@/lib/types/database";

/**
 * Patch initial passé à `onToggleSuivi(key, patch)` quand l'user interagit
 * avec un SidePanel dont l'alerte n'est PAS encore suivie en BDD (option A
 * du Lot 6 — auto-create à la première interaction).
 *
 * Sémantique des champs :
 *  - `statut`              : statut à persister au moment de l'INSERT (défaut 'en_attente').
 *  - `resolvedSummary`     : obligatoire si `statut === 'resolu'` (clôture directe).
 *  - `origine`             : origine/hypothèse à persister.
 *  - `responsableId`       : si explicitement fourni (y compris null), on écrase
 *                            la résolution auto du directeur ; si undefined, on
 *                            laisse `resolveDefaultResponsable()` décider.
 *  - `comment`             : commentaire à insérer dans suivi_activite après
 *                            la création du suivi.
 *
 * Un patch vide (ou undefined) correspond au flow "Suivre" classique : on crée
 * un suivi avec les défauts BDD.
 */
export interface SuiviInitialPatch {
  statut?: SuiviStatut;
  resolvedSummary?: string;
  origine?: SuiviOrigine | null;
  responsableId?: string | null;
  comment?: string;
}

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

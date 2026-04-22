// ============================================================
// Mapper : VSuiviRow (BDD / vue v_suivi) → SuiviItem (UI)
// ============================================================
// L'UI manipule des numbers ; PostgREST renvoie les numeric en string.
// L'UI ne connaît que 3 statuts ; la BDD en a 4 (+ 'ignore' = soft-delete).
// On filtre les 'ignore' en amont (cf. listSuivis côté page).
// ============================================================

import type { VSuiviRow, SuiviStatut as DbStatut } from "@/lib/types/database";
import type { SuiviItem, SuiviStatut } from "@/lib/data/types";
import { alertKey } from "@/lib/data/types";
import { MAGASINS_EXTERNES_DEFAULT } from "@/lib/data/calculations";

// Set d'appartenance externe pour un O(1) lookup au mapping.
// Comparaison sur le nom humain du magasin (row.magasin_nom), qui correspond
// aux entrées de MAGASINS_EXTERNES_DEFAULT (ex : "HYPER U LA ROCHELLE BEAULIEU").
const EXTERNES_SET = new Set<string>(MAGASINS_EXTERNES_DEFAULT);

const UI_STATUTS: SuiviStatut[] = ["en_attente", "en_cours", "resolu"];

function isUiStatut(s: DbStatut): s is SuiviStatut {
  return (UI_STATUTS as string[]).includes(s);
}

function num(v: string | null): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function nonNull(v: number | null): number {
  return v ?? 0;
}

/**
 * Convertit une ligne de la vue v_suivi en SuiviItem pour l'UI.
 * Retourne null si le statut n'est pas exposé côté UI (ex : 'ignore').
 */
export function mapVSuiviToSuiviItem(row: VSuiviRow): SuiviItem | null {
  if (!isUiStatut(row.statut)) return null;
  if (!row.magasin_nom) return null;

  const magasin = row.magasin_nom;
  const key = alertKey({
    magasin,
    secteur: row.secteur,
    famille_caisse: row.famille_caisse,
  } as Parameters<typeof alertKey>[0]);

  return {
    id: row.id,
    key,
    magasin,
    filiere: row.filiere,
    secteur: row.secteur,
    famille_caisse: row.famille_caisse,
    statut: row.statut,
    responsable:
      [row.responsable_prenom, row.responsable_nom]
        .filter(Boolean)
        .join(" ")
        .trim() || null,
    responsableInitiales: row.responsable_initiales,
    tag: row.tag ?? "court",
    streak: nonNull(row.streak),
    caEnJeu: num(row.ca_en_jeu),
    evol: num(row.evol),
    ecart: num(row.ecart),
    // BDD = single origine ; UI attend un tableau → on emballe
    origines: row.origine ? [row.origine] : [],
    // L'activité n'est pas chargée ici (fetch séparé à l'ouverture du SidePanel)
    activites: [],
    addedAt: row.created_at,
    updatedAt: row.updated_at,
    // Détection AutresU via le nom du magasin (déterministe, pas de colonne BDD).
    isAutresU: EXTERNES_SET.has(magasin),
  };
}

/**
 * Mappe un tableau de lignes BDD en SuiviItem UI, en retirant les 'ignore'.
 */
export function mapVSuivisToSuiviItems(rows: VSuiviRow[]): SuiviItem[] {
  return rows.map(mapVSuiviToSuiviItem).filter((x): x is SuiviItem => x !== null);
}

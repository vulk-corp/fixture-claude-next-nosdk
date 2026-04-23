// Types & données mock pour la page "Gérer les magasins"
// NOTE: l'approvisionnement réel (Supabase) viendra plus tard.
// Pour l'instant on travaille avec un state client seeded par ces données.

import { MAGASINS_SAGEAU, MAGASINS_EXTERNES_DEFAULT } from "./calculations";

export type Appartenance = "groupement" | "reseau";
export type Enseigne = "cooperative-u" | "monoprix";
export type Format = "hyper" | "super" | "express" | "marche";
export type TypeLocalisation = "urbain" | "periurbain" | "rural";
export type DataStatus = "ok" | "late" | "none";

export interface MagasinNote {
  id: string;
  date: string;   // ISO date
  author: string;
  text: string;
}

export interface MagasinServices {
  drive: boolean;
  livraison: boolean;
  traiteur: boolean;
  location: boolean;
  stationService: boolean;
}

export interface MagasinFull {
  id: string;
  nom: string;
  code?: string;
  ville: string;
  codePostal?: string;
  appartenance: Appartenance;
  enseigne?: Enseigne;
  format: Format;
  typeLocalisation?: TypeLocalisation;
  surface?: number;            // m²
  services: MagasinServices;
  dateOuverture?: string;      // année ou ISO date
  dateRenovation?: string;
  dateReprise?: string;
  directeurs: string[];        // ids utilisateurs — champ libre en attendant la vraie liste
  notes: MagasinNote[];
  dataStatus: DataStatus;
  archived: boolean;
  updatedAt: string;           // ISO
  /**
   * Nom exact tel qu'il apparaît dans les exports Excel UPERF.
   * Sert de clé de matching à l'ingestion hebdomadaire du CA.
   * Voir migration 004_ingestion (colonne magasins.nom_uperf).
   */
  nomUperf?: string;
}

/**
 * Pré-mapping nom officiel → nom UPERF pour les 10 magasins du groupement Sageau.
 * Source : migration 004_ingestion.sql (en-têtes R3 du fichier UPERF observé le 18/04/2026).
 */
export const NOM_UPERF_PREFILL: Record<string, string> = {
  "vaucresson": "VAUCRESSON",
  "le chesnay pottier": "LE CHESNAY POTTIER SU",
  "le port marly": "LE PORT MARLY SU",
  "noisy le roi": "NOISY LE ROI SU",
  "le plessis robinson": "LE PLESSIS ROBINSON",
  "versailles": "VERSAILLES",
  "poissy": "POISSY",
  "savigny sur orge": "SAVIGNY SUR ORGE",
  "rocquencourt": "ROCQUENCOURT",
  "le chesnay louveciennes": "LE CHESNAY LOUVECIENNES",
};

// ─── Labels FR pour l'UI ────────────────────────────────────────
export const APPARTENANCE_LABEL: Record<Appartenance, string> = {
  groupement: "Mon groupement",
  reseau: "Autres U",
};

export const ENSEIGNE_LABEL: Record<Enseigne, string> = {
  "cooperative-u": "Coopérative U",
  monoprix: "Monoprix",
};

export const FORMAT_LABEL: Record<Format, string> = {
  hyper: "Hyper",
  super: "Super",
  express: "Express",
  marche: "Marché",
};

export const FORMAT_ABBR: Record<Format, string> = {
  hyper: "HU",
  super: "SU",
  express: "UE",
  marche: "MU",
};

export const LOCALISATION_LABEL: Record<TypeLocalisation, string> = {
  urbain: "Urbain",
  periurbain: "Périurbain",
  rural: "Rural",
};

// ─── Seed data ──────────────────────────────────────────────────
const EMPTY_SERVICES: MagasinServices = {
  drive: false,
  livraison: false,
  traiteur: false,
  location: false,
  stationService: false,
};

function seed(
  nom: string,
  appartenance: Appartenance,
  overrides: Partial<MagasinFull> = {},
): MagasinFull {
  return {
    id: crypto.randomUUID?.() ?? `mag-${nom}`,
    nom,
    ville: overrides.ville ?? "",
    appartenance,
    format: overrides.format ?? "super",
    enseigne: "cooperative-u",
    services: { ...EMPTY_SERVICES, ...(overrides.services ?? {}) },
    directeurs: [],
    notes: [],
    dataStatus: "ok",
    archived: false,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

/**
 * Génère des magasins seed à partir des constantes existantes
 * (calculations.ts) pour rester cohérent avec le reste du produit.
 */
export function getSeedMagasins(): MagasinFull[] {
  const now = new Date().toISOString();

  // Groupement (10 magasins)
  const groupement: MagasinFull[] = MAGASINS_SAGEAU.map((raw) => {
    // Détection format à partir du nom
    const isHyper = raw.toLowerCase().includes("hyper");
    const isExpress = raw.toLowerCase().includes("express");
    const isMarche = raw.toLowerCase().includes("marché");

    const nomOfficiel = titleCase(raw);
    const nomUperf = NOM_UPERF_PREFILL[nomOfficiel.toLowerCase().trim()];

    return seed(nomOfficiel, "groupement", {
      format: isHyper ? "hyper" : isExpress ? "express" : isMarche ? "marche" : "super",
      ville: titleCase(raw.replace(/\s*(SU|SUPER U|HYPER U|U EXPRESS|MARCHE U)\s*/gi, "").trim()) || nomOfficiel,
      typeLocalisation: "periurbain",
      services: { ...EMPTY_SERVICES, drive: true },
      dataStatus: "ok",
      updatedAt: now,
      nomUperf,
    });
  });

  // Quelques ajustements ciblés pour rendre le seed crédible
  const versailles = groupement.find((m) => m.nom.toLowerCase().includes("versailles"));
  if (versailles) {
    versailles.dateReprise = "2026-03-01";
    versailles.format = "hyper";
    versailles.typeLocalisation = "urbain";
    versailles.surface = 5800;
    versailles.services = { drive: true, livraison: true, traiteur: true, location: false, stationService: false };
    versailles.dataStatus = "late";
    versailles.codePostal = "78000";
    versailles.notes = [
      {
        id: crypto.randomUUID?.() ?? "n1",
        date: "2026-04-10T09:00:00.000Z",
        author: "Max Sageau",
        text:
          "Conflit fournisseur crémerie, moitié des SKU en rupture — impact attendu sur le rayon jusque fin avril.",
      },
      {
        id: crypto.randomUUID?.() ?? "n2",
        date: "2026-03-28T09:00:00.000Z",
        author: "Max Sageau",
        text: "Décalage du pack promo de Pâques (semaine 14 au lieu de 13).",
      },
    ];
  }

  const vaucresson = groupement.find((m) => m.nom.toLowerCase().includes("vaucresson"));
  if (vaucresson) {
    vaucresson.surface = 2400;
    vaucresson.codePostal = "92420";
    vaucresson.services = { drive: true, livraison: true, traiteur: false, location: false, stationService: false };
  }

  const plessis = groupement.find((m) => m.nom.toLowerCase().includes("plessis"));
  if (plessis) {
    plessis.surface = 2100;
    plessis.codePostal = "92350";
    plessis.typeLocalisation = "urbain";
    plessis.services = { drive: true, livraison: false, traiteur: false, location: false, stationService: false };
  }

  // Réseau (3 magasins externes par défaut)
  const reseau: MagasinFull[] = MAGASINS_EXTERNES_DEFAULT.map((raw) => {
    const isHyper = raw.toLowerCase().includes("hyper");
    const isExpress = raw.toLowerCase().includes("express");
    return seed(titleCase(raw), "reseau", {
      format: isHyper ? "hyper" : isExpress ? "express" : "super",
      ville: titleCase(
        raw.replace(/\s*(HYPER U|SUPER U|U EXPRESS|UTILE)\s*/gi, " ").trim(),
      ),
      typeLocalisation: "urbain",
      services: { ...EMPTY_SERVICES, drive: true },
      dataStatus: isExpress ? "none" : "ok",
      updatedAt: now,
    });
  });

  return [...groupement, ...reseau];
}

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

// ─── Directeurs mock ────────────────────────────────────────────
export const MOCK_DIRECTEURS: { id: string; label: string }[] = [
  { id: "max", label: "Max Sageau" },
  { id: "arnaud", label: "Arnaud M." },
  { id: "nicolas", label: "Nicolas Venet" },
];

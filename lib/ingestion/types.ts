// ─── Types partagés du module d'ingestion ────────────────────────────────────
//
// ParsedRow      : 1 ligne = 1 (magasin × famille de caisse) d'un export UPERF
// ParsedFile     : résultat complet du parsing (rows + métadonnées)
// ParseStats     : compteurs pour valider que le parsing a bien tourné
// ─────────────────────────────────────────────────────────────────────────────

export interface ParsedRow {
  /** Nom du magasin tel qu'il apparaît dans l'en-tête Excel UPERF (ex: "VAUCRESSON"). */
  magasin_uperf: string;
  /** Filière (niveau 1 de la hiérarchie produit, ex: "ELDPH", "PRODUITS FRAIS"). */
  filiere: string;
  /** Secteur d'activité (niveau 2, ex: "EPICERIE", "CREMERIE L.S."). */
  secteur: string;
  /** Famille de caisse (niveau 3, ex: "PANIFICATION"). */
  famille_caisse: string;
  /** Chiffre d'affaires de la semaine pour ce magasin × famille (€, peut être 0). */
  ca: number;
}

export interface ParseStats {
  /** Nombre de lignes de données parcourues (hors lignes totalement vides). */
  totalRows: number;
  /** Lignes agrégées ignorées (Total magasin, total filière, total secteur). */
  aggregateRows: number;
  /** Cellules CA nulles/vides ignorées (magasin n'a pas cette famille). */
  emptyRows: number;
  /** Nombre de ParsedRow émis (= feuilles du niveau famille). */
  leafRows: number;
}

export interface ParsedFile {
  /** Liste ordonnée des noms UPERF détectés dans l'en-tête (ligne 3). */
  magasinsUperf: string[];
  /** Toutes les lignes feuilles émises. */
  rows: ParsedRow[];
  /** Statistiques de parsing pour validation. */
  stats: ParseStats;
}

// ─── Types du validator ──────────────────────────────────────────────────────

/** Magasin UPERF reconnu : mapping exact avec magasins.nom_uperf en BDD. */
export interface MagasinMatchRecognized {
  nom_uperf: string;
  magasin_id: string;
  nom_officiel: string;
}

/** Suggestion fuzzy pour un magasin non reconnu (score de Sørensen-Dice, 0..1). */
export interface MagasinSuggestion {
  magasin_id: string;
  nom_officiel: string;
  nom_uperf_existant: string | null;
  score: number;
}

/** Magasin UPERF sans mapping exact : propose des suggestions à l'uploader. */
export interface MagasinMatchUnknown {
  nom_uperf: string;
  suggestions: MagasinSuggestion[];
}

/** Famille de caisse existante en BDD, avec son id pour insertion directe. */
export interface FamilleMatchExisting {
  filiere: string;
  secteur: string;
  famille_caisse: string;
  famille_caisse_id: number;
}

/** Famille inconnue : sera auto-créée au commit (auto_created=true). */
export interface FamilleMatchNew {
  filiere: string;
  secteur: string;
  famille_caisse: string;
  /** La filière parente existe-t-elle déjà ? Si non, il faudra la créer aussi. */
  filiere_exists: boolean;
  /** Le secteur parent existe-t-il déjà ? Si non, il faudra le créer aussi. */
  secteur_exists: boolean;
}

/** Warning non bloquant sur une ligne du fichier (CA négatif, doublon). */
export interface ValidationWarning {
  type: 'negative_ca' | 'duplicate';
  magasin_uperf: string;
  filiere: string;
  secteur: string;
  famille_caisse: string;
  message: string;
}

/** Filet de sécurité : données déjà en BDD pour (annee, semaine) fournie. */
export interface ExistingDataInfo {
  annee: number;
  semaine: number;
  rowCount: number;
  /** Noms de magasins (officiels) pour lesquels des données existent déjà. */
  magasins: string[];
}

/** Rapport complet de validation — prêt pour affichage dans l'UI preview. */
export interface ValidationReport {
  magasins: {
    recognized: MagasinMatchRecognized[];
    unknown: MagasinMatchUnknown[];
  };
  familles: {
    existing: FamilleMatchExisting[];
    new: FamilleMatchNew[];
  };
  warnings: ValidationWarning[];
  /** null si annee+semaine non fournis, sinon info sur les données existantes. */
  existingData: ExistingDataInfo | null;
  totals: {
    rowsTotal: number;
    magasinsRecognized: number;
    magasinsUnknown: number;
    famillesExisting: number;
    famillesNew: number;
    /** CA total parsé par nom UPERF (utile pour afficher dans la preview). */
    caParMagasinUperf: Record<string, number>;
  };
  /** true SSI tous les magasins UPERF ont un mapping en BDD. */
  canCommit: boolean;
}

// ─── Types du commit ─────────────────────────────────────────────────────────

/** Input utilisateur pour lancer le commit d'un upload validé. */
export interface CommitInput {
  /** Année ISO de la semaine (ex: 2026). */
  annee: number;
  /** Numéro de semaine ISO (1..53). */
  semaine: number;
  /** ID du profil uploader qui lance le commit (pour audit). */
  userId: string;
  /** Nom du fichier Excel uploadé (pour audit). */
  fichier: string;
}

/** Résultat retourné par la fonction SQL commit_ca_upload. */
export interface CommitResult {
  upload_id: string;
  rows_inserted: number;
  familles_created: number;
  date_debut: string; // ISO YYYY-MM-DD
  date_fin: string;   // ISO YYYY-MM-DD
  duration_ms: number;
}

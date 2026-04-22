// ─── Raw data row ─────────────────────────────────────────────────────────────
export interface CaRow {
  annee: number;
  semaine: number;
  date_debut: string;
  magasin: string;
  filiere: string | null;
  secteur: string | null;
  famille_caisse: string | null;
  ca: number;
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export type Quadrant = 'q1' | 'q2' | 'q3' | 'q4';

export interface MagasinEntry {
  magasin: string;
  ca2026: number;
  ca2025: number;
  evolMag: number; // (ca2026 - ca2025) / ca2025
  evolGrp: number; // évolution groupement cette semaine
  delta: number;   // evolMag - evolGrp (pts au-dessus/dessous du groupe)
  statut: Quadrant;
  streak: number;  // semaines consécutives dans ce quadrant
}

export interface SparkBar {
  semaine: number;
  sign: 'pos' | 'neg';
  heightPct: number; // 0-100
}

export interface DashboardData {
  caGrp2026: number;
  caGrp2025: number;
  evolGrp: number;
  dateDebut: string;
  semaine: number;
  stores: MagasinEntry[];
  sparkline: SparkBar[];
}

// ─── Tendances ────────────────────────────────────────────────────────────────
export interface TendanceAlert {
  magasin: string;
  filiere: string | null;
  secteur: string | null;
  famille_caisse: string;
  ca2026: number;
  ca2025: number;
  caEnJeu: number;      // ca2026 - ca2025 (€)
  evol: number;         // (ca2026 - ca2025) / ca2025
  mean: number;         // moyenne groupe secteur×famille
  sigma: number;        // écart-type groupe
  ecart: number;        // evol - mean (pts)
  z: number;            // Z-score court terme (0 si signal long only)
  tag: 'court' | 'long' | 'both';
  zMoy: number | null;  // moyenne Z sur 4 semaines (signal long)
  zScores: (number | undefined)[] | null; // Z hebdo sur 4 semaines
  weeks4: number[] | null;               // semaines de la fenêtre long
  streak: number;       // semaines consécutives en alerte
}

export interface TendancesData {
  alerts: TendanceAlert[];
  weeks4: number[];
  dateDebut: string | undefined;
  semaine: number;
  nbCourt: number;  // signaux Courte (pour KPI)
  nbLong: number;   // signaux Longue (pour KPI)
}

// ─── Autres U ─────────────────────────────────────────────────────────────────
export interface AutresUData {
  alerts: TendanceAlert[];
  weeks4: number[];
  dateDebut: string | undefined;
  semaine: number;
  nbSurperf: number; // combinaisons magasin×secteur en hausse ≥ 2 semaines
}

// ─── KPI counts ───────────────────────────────────────────────────────────────
export interface KpiCounts {
  tendancesALaBaisse: number;  // alertes négatives semaine courante (Sageau)
  performancesNotables: number; // tops réseau (Autres U)
}

// ─── Seuils de détection ────────────────────────────────────────────────────
export interface SeuilOverride {
  secteur: string;
  famille_caisse: string | null;  // null = tout le secteur
  zCourtTerme?: number | null;
  zLongTerme?: number | null;
  fenetreGlissante?: number | null;
  streakOrange?: number | null;
  streakRouge?: number | null;
}

export interface SeuilsConfig {
  zCourtTerme: number;        // |Z| > seuil pour alerte court terme (défaut : 2)
  zLongTerme: number;         // |Z̄| > seuil pour alerte long terme (défaut : 1.5)
  fenetreGlissante: number;   // nb semaines fenêtre glissante (défaut : 4)
  streakOrange: number;       // sem. consécutives pour badge orange (défaut : 2)
  streakRouge: number;        // sem. consécutives pour badge rouge (défaut : 4)
  overrides: SeuilOverride[];
}

export const DEFAULT_SEUILS: SeuilsConfig = {
  zCourtTerme: 2,
  zLongTerme: 1.5,
  fenetreGlissante: 4,
  streakOrange: 2,
  streakRouge: 4,
  overrides: [],
};

/** Résout les seuils pour un secteur/famille (override exact > secteur > global) */
export function resolveSeuils(
  seuils: SeuilsConfig,
  secteur: string | null,
  famille_caisse: string | null
): Omit<SeuilsConfig, 'overrides'> {
  const base = {
    zCourtTerme: seuils.zCourtTerme,
    zLongTerme: seuils.zLongTerme,
    fenetreGlissante: seuils.fenetreGlissante,
    streakOrange: seuils.streakOrange,
    streakRouge: seuils.streakRouge,
  };

  if (!seuils.overrides?.length || !secteur) return base;

  // Override exact (secteur + famille)
  const exact = seuils.overrides.find(
    (o) => o.secteur === secteur && o.famille_caisse && o.famille_caisse === famille_caisse
  );
  if (exact) return applyOverride(base, exact);

  // Override secteur seul
  const sector = seuils.overrides.find(
    (o) => o.secteur === secteur && !o.famille_caisse
  );
  if (sector) return applyOverride(base, sector);

  return base;
}

function applyOverride(
  base: Omit<SeuilsConfig, 'overrides'>,
  ov: SeuilOverride
): Omit<SeuilsConfig, 'overrides'> {
  return {
    zCourtTerme: ov.zCourtTerme ?? base.zCourtTerme,
    zLongTerme: ov.zLongTerme ?? base.zLongTerme,
    fenetreGlissante: ov.fenetreGlissante ?? base.fenetreGlissante,
    streakOrange: ov.streakOrange ?? base.streakOrange,
    streakRouge: ov.streakRouge ?? base.streakRouge,
  };
}

// ─── Helpers partagés ────────────────────────────────────────────────────────
// ⚠️ DOIT rester aligné sur buildSuiviKey() dans app/actions/suivi.ts :
//    secteur null/undefined → "" (pas "null" littéral via template string).
//    Sinon la Set<key> côté UI ne matche jamais la Map renvoyée par
//    listActiveSuivisKeys pour les lignes où secteur est null (typique des
//    alertes Autres U sans secteur, mais aussi /tendances pour certaines
//    familles sans rattachement secteur).
export function alertKey(a: TendanceAlert): string {
  return `${a.magasin}||${a.secteur ?? ""}||${a.famille_caisse}`;
}

// ─── Suivi ────────────────────────────────────────────────────────────────────
export type SuiviStatut = 'en_attente' | 'en_cours' | 'resolu';

export interface SuiviActivite {
  id: string;
  type: 'comment' | 'statut_change' | 'responsable_change' | 'origine_change';
  content: string;
  author: string;
  date: string; // ISO
}

export interface SuiviItem {
  id?: string;                   // UUID BDD (optionnel pour compat mock)
  key: string;                   // `magasin||secteur||famille_caisse`
  magasin: string;
  filiere: string | null;
  secteur: string | null;
  famille_caisse: string;
  statut: SuiviStatut;
  responsable: string | null;    // nom affiché
  responsableInitiales: string | null;
  tag: 'court' | 'long' | 'both';
  streak: number;
  caEnJeu: number;               // € vs A-1
  evol: number;                  // ratio
  ecart: number;                 // pts vs groupe
  origines: string[];
  activites: SuiviActivite[];
  addedAt: string;               // ISO
  updatedAt: string;             // ISO
  /**
   * True si le suivi concerne un magasin externe (liste MAGASINS_EXTERNES_DEFAULT),
   * typiquement créé depuis /tendances/autres-u. Sert à router le bon SidePanel
   * depuis /suivi : AutresUSidePanel (hypothèses de surperformance) vs SidePanel
   * (origines de baisse). Calculé au mapping, pas stocké en BDD — si la liste
   * MAGASINS_EXTERNES_DEFAULT évolue, le flag se réévalue au prochain refresh.
   */
  isAutresU: boolean;
}

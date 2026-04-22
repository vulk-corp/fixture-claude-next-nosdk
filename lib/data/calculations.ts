import type { CaRow, DashboardData, MagasinEntry, Quadrant, KpiCounts, SparkBar } from './types';

// ─── Constants ───────────────────────────────────────────────────────────────
export const MAGASINS_SAGEAU = [
  'VAUCRESSON', 'LE CHESNAY POTTIER SU', 'LE PORT MARLY SU',
  'NOISY LE ROI SU', 'LE PLESSIS ROBINSON', 'VERSAILLES',
  'POISSY', 'SAVIGNY SUR ORGE', 'ROCQUENCOURT', 'LE CHESNAY LOUVECIENNES',
];

export const MAGASINS_EXTERNES_DEFAULT = [
  'HYPER U LA ROCHELLE BEAULIEU',
  'SUPER U PARIS CUSTINE',
  'U EXPRESS UTILE LA ROCHELLE',
];

// ─── Helpers formatage (purs, sans données) ───────────────────────────────────
/** Format number as "4,82 M€" or "712 K€" */
export function fmtK(n: number): string {
  if (Math.abs(n) >= 1_000_000) return (n / 1_000_000).toFixed(2).replace('.', ',') + ' M€';
  if (Math.abs(n) >= 1_000) return Math.round(n / 1_000) + ' K€';
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
}

/** Format signed percentage "+2,5%" */
export function fmtPct(n: number): string {
  return (n >= 0 ? '+' : '') + (n * 100).toFixed(1).replace('.', ',') + '%';
}

// ─── Date formatting ─────────────────────────────────────────────────────────
export function formatDateRange(dateDebut: string, semaine: number): string {
  void semaine;
  const start = new Date(dateDebut);
  const end = new Date(dateDebut);
  end.setDate(end.getDate() + 6);
  const fmt = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const year = start.getFullYear();
  return `${fmt(start)} – ${fmt(end)} ${year}`;
}

// ─── Helpers internes (reçoivent les données en param) ───────────────────────

function buildGroupementHebdo(rawDataSageau: CaRow[]) {
  const map: Record<string, { annee: number; semaine: number; date_debut: string; ca: number }> = {};
  rawDataSageau.forEach((r) => {
    const k = `${r.annee}-${r.semaine}`;
    if (!map[k]) map[k] = { annee: r.annee, semaine: r.semaine, date_debut: r.date_debut, ca: 0 };
    map[k].ca += r.ca;
  });
  return Object.values(map);
}

function buildMagasinsHebdo(rawDataSageau: CaRow[]) {
  const map: Record<string, { annee: number; semaine: number; date_debut: string; magasin: string; ca: number }> = {};
  rawDataSageau.forEach((r) => {
    const k = `${r.annee}-${r.semaine}-${r.magasin}`;
    if (!map[k]) map[k] = { annee: r.annee, semaine: r.semaine, date_debut: r.date_debut, magasin: r.magasin, ca: 0 };
    map[k].ca += r.ca;
  });
  return Object.values(map);
}

function classifyQuadrant(evolMag: number, evolGrp: number): Quadrant {
  if (evolMag > 0 && evolMag > evolGrp) return 'q1';
  if (evolMag > 0 && evolMag <= evolGrp) return 'q2';
  if (evolMag <= 0 && evolMag > evolGrp) return 'q3';
  return 'q4';
}

type GroupementHebdo = ReturnType<typeof buildGroupementHebdo>;
type MagasinsHebdo   = ReturnType<typeof buildMagasinsHebdo>;

function computeQuadrantStreak(
  magasin: string,
  currentQuadrant: Quadrant,
  currentWeek: number,
  allWeeks: number[],
  groupementHebdo: GroupementHebdo,
  magasinsHebdo: MagasinsHebdo,
): number {
  const idx = allWeeks.indexOf(currentWeek);
  let streak = 1;

  for (let i = idx - 1; i >= 0; i--) {
    const w = allWeeks[i];
    const g26 = groupementHebdo.find((r) => r.annee === 2026 && r.semaine === w);
    const g25 = groupementHebdo.find((r) => r.annee === 2025 && r.semaine === w);
    if (!g26 || !g25) break;
    const evolGrp = (g26.ca - g25.ca) / g25.ca;

    const m26 = magasinsHebdo.find((r) => r.annee === 2026 && r.semaine === w && r.magasin === magasin);
    const m25 = magasinsHebdo.find((r) => r.annee === 2025 && r.semaine === w && r.magasin === magasin);
    if (!m26 || !m25 || m25.ca === 0) break;

    const evolMag = (m26.ca - m25.ca) / m25.ca;
    if (classifyQuadrant(evolMag, evolGrp) === currentQuadrant) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

function buildSparkline(
  currentWeek: number,
  allWeeks: number[],
  groupementHebdo: GroupementHebdo,
  n = 8,
): SparkBar[] {
  const idx = allWeeks.indexOf(currentWeek);
  const weeks = allWeeks.slice(Math.max(0, idx - n + 1), idx + 1);

  const evols = weeks.map((w) => {
    const g26 = groupementHebdo.find((r) => r.annee === 2026 && r.semaine === w);
    const g25 = groupementHebdo.find((r) => r.annee === 2025 && r.semaine === w);
    if (!g26 || !g25 || g25.ca === 0) return { semaine: w, sign: 'pos' as const, evolAbs: 0 };
    const evol = (g26.ca - g25.ca) / g25.ca;
    return { semaine: w, sign: evol >= 0 ? ('pos' as const) : ('neg' as const), evolAbs: Math.abs(evol) };
  });

  const maxAbs = Math.max(...evols.map((e) => e.evolAbs), 0.001);

  return evols.map((e) => ({
    semaine: e.semaine,
    sign: e.sign,
    heightPct: e.evolAbs === 0 ? 10 : Math.round((e.evolAbs / maxAbs) * 100),
  }));
}

// ─── Fonctions exportées (rawData en premier paramètre) ───────────────────────

export function getWeeks2026(rawData: CaRow[]): number[] {
  return [...new Set(rawData.filter((r) => r.annee === 2026).map((r) => r.semaine))].sort((a, b) => a - b);
}

export function getLatestWeek(rawData: CaRow[]): number {
  const weeks = getWeeks2026(rawData);
  return weeks[weeks.length - 1];
}

export function computeDashboard(rawData: CaRow[], week: number): DashboardData | null {
  const rawDataSageau   = rawData.filter((r) => MAGASINS_SAGEAU.includes(r.magasin));
  const allWeeks        = getWeeks2026(rawData);
  const groupementHebdo = buildGroupementHebdo(rawDataSageau);
  const magasinsHebdo   = buildMagasinsHebdo(rawDataSageau);

  const g26 = groupementHebdo.find((r) => r.annee === 2026 && r.semaine === week);
  const g25 = groupementHebdo.find((r) => r.annee === 2025 && r.semaine === week);
  if (!g26 || !g25) return null;

  const evolGrp = (g26.ca - g25.ca) / g25.ca;

  const m26list = magasinsHebdo.filter((r) => r.annee === 2026 && r.semaine === week);
  const m25map: Record<string, number> = {};
  magasinsHebdo
    .filter((r) => r.annee === 2025 && r.semaine === week)
    .forEach((r) => { m25map[r.magasin] = r.ca; });

  const stores: MagasinEntry[] = [];

  m26list.forEach((r) => {
    const ca25 = m25map[r.magasin];
    if (!ca25 || ca25 === 0) return;
    const evolMag = (r.ca - ca25) / ca25;
    const statut  = classifyQuadrant(evolMag, evolGrp);
    const streak  = computeQuadrantStreak(r.magasin, statut, week, allWeeks, groupementHebdo, magasinsHebdo);

    stores.push({
      magasin: r.magasin,
      ca2026: r.ca,
      ca2025: ca25,
      evolMag,
      evolGrp,
      delta: evolMag - evolGrp,
      statut,
      streak,
    });
  });

  stores.sort((a, b) => {
    const order: Record<Quadrant, number> = { q1: 0, q2: 1, q3: 2, q4: 3 };
    if (order[a.statut] !== order[b.statut]) return order[a.statut] - order[b.statut];
    return b.delta - a.delta;
  });

  const sparkline = buildSparkline(week, allWeeks, groupementHebdo);

  return {
    caGrp2026: g26.ca,
    caGrp2025: g25.ca,
    evolGrp,
    dateDebut: g26.date_debut,
    semaine: week,
    stores,
    sparkline,
  };
}

// ─── KPI counts ──────────────────────────────────────────────────────────────

function computeZScoresForWeek(
  rawDataFamilleSageau: CaRow[],
  week: number,
): Map<string, { z: number; caEnJeu: number }> {
  const rows26 = rawDataFamilleSageau.filter((r) => r.annee === 2026 && r.semaine === week);
  const rows25 = rawDataFamilleSageau.filter((r) => r.annee === 2025 && r.semaine === week);

  const idx25: Record<string, CaRow> = {};
  rows25.forEach((r) => { idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`] = r; });

  const evols: Array<{ key: string; evol: number; caEnJeu: number; famKey: string }> = [];
  rows26.forEach((r) => {
    const r25 = idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`];
    if (!r25 || r25.ca === 0) return;
    evols.push({
      key: `${r.magasin}||${r.secteur}||${r.famille_caisse}`,
      evol: (r.ca - r25.ca) / r25.ca,
      caEnJeu: r.ca - r25.ca,
      famKey: `${r.secteur}||${r.famille_caisse}`,
    });
  });

  const famEvols: Record<string, number[]> = {};
  evols.forEach((e) => {
    if (!famEvols[e.famKey]) famEvols[e.famKey] = [];
    famEvols[e.famKey].push(e.evol);
  });

  const result = new Map<string, { z: number; caEnJeu: number }>();
  evols.forEach((e) => {
    const vals = famEvols[e.famKey];
    if (!vals || vals.length < 3) return;
    const mean  = vals.reduce((s, v) => s + v, 0) / vals.length;
    const sigma = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length);
    if (sigma === 0) return;
    const z = (e.evol - mean) / sigma;
    if (Math.abs(z) > 2) result.set(e.key, { z, caEnJeu: e.caEnJeu });
  });

  return result;
}

function computePerformancesNotables(
  rawData: CaRow[],
  rawDataFamilleSageau: CaRow[],
  week: number,
  magasinsExternes = MAGASINS_EXTERNES_DEFAULT,
): number {
  if (magasinsExternes.length === 0) return 0;

  const rows26Sageau = rawDataFamilleSageau.filter((r) => r.annee === 2026 && r.semaine === week);
  const rows25Sageau = rawDataFamilleSageau.filter((r) => r.annee === 2025 && r.semaine === week);
  const idx25Sageau: Record<string, CaRow> = {};
  rows25Sageau.forEach((r) => { idx25Sageau[`${r.magasin}||${r.secteur}||${r.famille_caisse}`] = r; });

  const famEvols: Record<string, number[]> = {};
  rows26Sageau.forEach((r) => {
    const r25 = idx25Sageau[`${r.magasin}||${r.secteur}||${r.famille_caisse}`];
    if (!r25 || r25.ca === 0) return;
    const fk = `${r.secteur}||${r.famille_caisse}`;
    if (!famEvols[fk]) famEvols[fk] = [];
    famEvols[fk].push((r.ca - r25.ca) / r25.ca);
  });

  const famStats: Record<string, { mean: number; sigma: number }> = {};
  Object.entries(famEvols).forEach(([fk, vals]) => {
    if (vals.length < 3) return;
    const mean  = vals.reduce((s, v) => s + v, 0) / vals.length;
    const sigma = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length);
    if (sigma > 0) famStats[fk] = { mean, sigma };
  });

  const ext26 = rawData.filter((r) => magasinsExternes.includes(r.magasin) && r.famille_caisse !== null && r.annee === 2026 && r.semaine === week);
  const ext25 = rawData.filter((r) => magasinsExternes.includes(r.magasin) && r.famille_caisse !== null && r.annee === 2025 && r.semaine === week);
  const idx25Ext: Record<string, CaRow> = {};
  ext25.forEach((r) => { idx25Ext[`${r.magasin}||${r.secteur}||${r.famille_caisse}`] = r; });

  let count = 0;
  ext26.forEach((r) => {
    const r25 = idx25Ext[`${r.magasin}||${r.secteur}||${r.famille_caisse}`];
    if (!r25 || r25.ca === 0) return;
    const fk    = `${r.secteur}||${r.famille_caisse}`;
    const stats = famStats[fk];
    if (!stats) return;
    const evol = (r.ca - r25.ca) / r25.ca;
    const z    = (evol - stats.mean) / stats.sigma;
    if (Math.abs(z) > 2) count++;
  });

  return count;
}

/**
 * @param scopeUperfNames  Si fourni (directeur), filtre `tendancesALaBaisse` sur ces magasins
 *                          uniquement. `null` ou omis = pas de scope (admin / comportement historique).
 *                          `performancesNotables` reste calculé sur les Autres U quoi qu'il arrive
 *                          (c'est un benchmark externe, non scopé).
 */
export function computeKpiCounts(
  rawData: CaRow[],
  week: number,
  scopeUperfNames?: string[] | null,
): KpiCounts {
  const rawDataFamilleSageau = rawData.filter(
    (r) => MAGASINS_SAGEAU.includes(r.magasin) && r.famille_caisse !== null
  );

  const zMap    = computeZScoresForWeek(rawDataFamilleSageau, week);
  const allWeeks = getWeeks2026(rawData);
  const idx     = allWeeks.indexOf(week);

  let prevKeys = new Set<string>();
  if (idx > 0) {
    const prevMap = computeZScoresForWeek(rawDataFamilleSageau, allWeeks[idx - 1]);
    prevKeys = new Set(prevMap.keys());
  }

  // Scope magasin : on filtre les clés dont la partie magasin n'est pas dans le scope.
  // Clé composite : `${magasin}||${secteur}||${famille_caisse}`.
  const scopeSet = scopeUperfNames && scopeUperfNames.length > 0
    ? new Set(scopeUperfNames)
    : null;

  let tendancesALaBaisse = 0;
  zMap.forEach(({ z, caEnJeu }, key) => {
    if (caEnJeu < 0 && z < 0 && !prevKeys.has(key)) {
      if (scopeSet) {
        const mag = key.split("||")[0];
        if (!scopeSet.has(mag)) return;
      }
      tendancesALaBaisse++;
    }
  });

  const performancesNotables = computePerformancesNotables(rawData, rawDataFamilleSageau, week);

  return { tendancesALaBaisse, performancesNotables };
}

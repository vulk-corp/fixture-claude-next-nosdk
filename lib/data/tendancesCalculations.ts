import type { CaRow, TendanceAlert, TendancesData, AutresUData, SeuilsConfig } from './types';
import { DEFAULT_SEUILS, resolveSeuils } from './types';
import caDataJson from './ca_data.json';
import { getWeeks2026, formatDateRange, MAGASINS_SAGEAU } from './calculations';

// ─── Raw data (module-level, cached by Node) ────────────────────────────────
const rawData = caDataJson as unknown as CaRow[];

const rawDataFamilleSageau = rawData.filter(
  (r) => MAGASINS_SAGEAU.includes(r.magasin) && r.famille_caisse !== null
);

// ─── Extraction secteurs / familles (pour la page Paramètres) ───────────────
export function getAllSecteurs(): string[] {
  return [...new Set(rawData.filter((r) => r.secteur).map((r) => r.secteur!))].sort();
}

export function getSecteurFamilles(): Record<string, string[]> {
  const map: Record<string, Set<string>> = {};
  rawData.filter((r) => r.secteur && r.famille_caisse).forEach((r) => {
    if (!map[r.secteur!]) map[r.secteur!] = new Set();
    map[r.secteur!].add(r.famille_caisse!);
  });
  const result: Record<string, string[]> = {};
  Object.keys(map).sort().forEach((k) => { result[k] = [...map[k]].sort(); });
  return result;
}

// ─── Formatters ─────────────────────────────────────────────────────────────
export function formatMagasin(name: string): string {
  return name
    .replace(/ SU$/, '')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function fmtPts(ecart: number): string {
  const val = (ecart * 100).toFixed(1);
  return (ecart >= 0 ? '+' : '') + val.replace('.', ',') + ' pts';
}

export function fmtPct(v: number): string {
  const val = (v * 100).toFixed(1);
  return (v >= 0 ? '+' : '') + val.replace('.', ',') + '%';
}

export function fmtEur(n: number): string {
  const abs = Math.abs(n);
  const sign = n >= 0 ? '+' : '−';
  if (abs >= 1_000_000) return sign + (abs / 1_000_000).toFixed(1).replace('.', ',') + ' M€';
  if (abs >= 1_000) return sign + Math.round(abs / 1_000).toLocaleString('fr-FR') + ' k€';
  return sign + Math.round(abs).toLocaleString('fr-FR') + ' €';
}

// ─── Court terme : Z-score semaine courante, |Z| > seuil ───────────────────
function computeTendances(
  week: number,
  seuils: SeuilsConfig = DEFAULT_SEUILS
): { alerts: TendanceAlert[]; dateDebut: string | undefined } {
  const rows26 = rawDataFamilleSageau.filter((r) => r.annee === 2026 && r.semaine === week);
  const rows25 = rawDataFamilleSageau.filter((r) => r.annee === 2025 && r.semaine === week);

  const idx25: Record<string, CaRow> = {};
  rows25.forEach((r) => { idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`] = r; });

  const evols: Array<{
    magasin: string; filiere: string | null; secteur: string | null; famille_caisse: string;
    ca2026: number; ca2025: number; caEnJeu: number; evol: number;
  }> = [];

  rows26.forEach((r) => {
    const r25 = idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`];
    if (!r25 || r25.ca === 0 || !r.famille_caisse) return;
    evols.push({
      magasin: r.magasin, filiere: r.filiere, secteur: r.secteur,
      famille_caisse: r.famille_caisse,
      ca2026: r.ca, ca2025: r25.ca,
      caEnJeu: r.ca - r25.ca,
      evol: (r.ca - r25.ca) / r25.ca,
    });
  });

  const famStats: Record<string, number[]> = {};
  evols.forEach((e) => {
    const fk = `${e.secteur}||${e.famille_caisse}`;
    if (!famStats[fk]) famStats[fk] = [];
    famStats[fk].push(e.evol);
  });

  const alerts: TendanceAlert[] = [];
  evols.forEach((e) => {
    const fk = `${e.secteur}||${e.famille_caisse}`;
    const vals = famStats[fk];
    if (!vals || vals.length < 3) return;
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    const sigma = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length);
    if (sigma === 0) return;
    const ecart = e.evol - mean;
    const z = ecart / sigma;
    const resolved = resolveSeuils(seuils, e.secteur, e.famille_caisse);
    if (Math.abs(z) > resolved.zCourtTerme) {
      alerts.push({ ...e, mean, sigma, ecart, z, tag: 'court', zMoy: null, zScores: null, weeks4: null, streak: 1 });
    }
  });

  alerts.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  const dateDebut = rows26[0]?.date_debut;
  return { alerts, dateDebut };
}

// ─── Z-score par semaine (pas de seuil — calcul brut) ───────────────────────
function computeZForWeek(week: number): Record<string, TendanceAlert> {
  const rows26 = rawDataFamilleSageau.filter((r) => r.annee === 2026 && r.semaine === week);
  const rows25 = rawDataFamilleSageau.filter((r) => r.annee === 2025 && r.semaine === week);

  const idx25: Record<string, CaRow> = {};
  rows25.forEach((r) => { idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`] = r; });

  const evols: Array<{
    magasin: string; filiere: string | null; secteur: string | null; famille_caisse: string;
    ca2026: number; ca2025: number; caEnJeu: number; evol: number;
  }> = [];

  rows26.forEach((r) => {
    const r25 = idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`];
    if (!r25 || r25.ca === 0 || !r.famille_caisse) return;
    evols.push({
      magasin: r.magasin, filiere: r.filiere, secteur: r.secteur,
      famille_caisse: r.famille_caisse,
      ca2026: r.ca, ca2025: r25.ca,
      caEnJeu: r.ca - r25.ca,
      evol: (r.ca - r25.ca) / r25.ca,
    });
  });

  const famStats: Record<string, number[]> = {};
  evols.forEach((e) => {
    const fk = `${e.secteur}||${e.famille_caisse}`;
    if (!famStats[fk]) famStats[fk] = [];
    famStats[fk].push(e.evol);
  });

  const result: Record<string, TendanceAlert> = {};
  evols.forEach((e) => {
    const fk = `${e.secteur}||${e.famille_caisse}`;
    const vals = famStats[fk];
    if (!vals || vals.length < 3) return;
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    const sigma = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length);
    if (sigma === 0) return;
    const ecart = e.evol - mean;
    const z = ecart / sigma;
    result[`${e.magasin}||${e.secteur}||${e.famille_caisse}`] = {
      ...e, mean, sigma, ecart, z, tag: 'long', zMoy: null, zScores: null, weeks4: null, streak: 1,
    };
  });
  return result;
}

// ─── Long terme : Z moyen sur fenêtre glissante, |Zmoy| > seuil ────────────
function computeSuiviTendances(
  week: number,
  seuils: SeuilsConfig = DEFAULT_SEUILS
): { alerts: TendanceAlert[]; weeks4: number[]; dateDebut: string | undefined } {
  const allWeeks = getWeeks2026();
  const wIdx = allWeeks.indexOf(week);
  const fenetre = seuils.fenetreGlissante;
  if (wIdx < fenetre - 1) return { alerts: [], weeks4: [], dateDebut: undefined };

  const wSlice: number[] = [];
  for (let i = wIdx - (fenetre - 1); i <= wIdx; i++) wSlice.push(allWeeks[i]);

  const zByWeek = wSlice.map((w) => computeZForWeek(w));
  const lastWeekData = zByWeek[fenetre - 1];

  const alerts: TendanceAlert[] = [];
  Object.keys(lastWeekData).forEach((key) => {
    const zScores = wSlice.map((_, i) => zByWeek[i][key]?.z);
    if (zScores.some((z) => z === undefined)) return;
    const zMoy = (zScores as number[]).reduce((s, z) => s + z, 0) / fenetre;
    const zW = zScores[fenetre - 1] as number;
    const entry = lastWeekData[key];
    const resolved = resolveSeuils(seuils, entry.secteur, entry.famille_caisse);
    if (Math.abs(zMoy) > resolved.zLongTerme && zW * zMoy > 0) {
      alerts.push({ ...entry, zScores, zMoy, weeks4: wSlice, tag: 'long', streak: 1 });
    }
  });

  alerts.sort((a, b) => (a.zMoy ?? 0) - (b.zMoy ?? 0));
  const dateDebut = rawData.find((r) => r.annee === 2026 && r.semaine === week)?.date_debut;
  return { alerts, weeks4: wSlice, dateDebut };
}

// ─── Cache streak (invalidé si les seuils changent) ─────────────────────────
let _alertKeysCacheHash = '';
let _alertKeysCache: Record<number, Set<string>> = {};

function getAlertKeysForWeek(week: number, seuils: SeuilsConfig): Set<string> {
  const hash = JSON.stringify(seuils);
  if (hash !== _alertKeysCacheHash) { _alertKeysCache = {}; _alertKeysCacheHash = hash; }
  if (_alertKeysCache[week]) return _alertKeysCache[week];

  const short = computeTendances(week, seuils);
  const long = computeSuiviTendances(week, seuils);
  const keys = new Set([
    ...short.alerts.map((a) => `${a.magasin}||${a.secteur}||${a.famille_caisse}`),
    ...long.alerts.map((a) => `${a.magasin}||${a.secteur}||${a.famille_caisse}`),
  ]);
  _alertKeysCache[week] = keys;
  return keys;
}

function computeConsecutiveWeeks(
  key: string,
  currentWeek: number,
  allWeeks: number[],
  seuils: SeuilsConfig
): number {
  const idx = allWeeks.indexOf(currentWeek);
  let count = 1;
  for (let i = idx - 1; i >= 0; i--) {
    const keys = getAlertKeysForWeek(allWeeks[i], seuils);
    if (keys.has(key)) count++;
    else break;
  }
  return count;
}

// ─── Combined : court + long, avec streak ────────────────────────────────────
export function computeCombinedTendances(
  week: number,
  seuils: SeuilsConfig = DEFAULT_SEUILS
): TendancesData {
  const short = computeTendances(week, seuils);
  const long = computeSuiviTendances(week, seuils);
  const allWeeks = getWeeks2026();

  const shortMap: Record<string, TendanceAlert> = {};
  short.alerts.forEach((a) => { shortMap[`${a.magasin}||${a.secteur}||${a.famille_caisse}`] = a; });

  const longMap: Record<string, TendanceAlert> = {};
  long.alerts.forEach((a) => { longMap[`${a.magasin}||${a.secteur}||${a.famille_caisse}`] = a; });

  const allKeys = new Set([...Object.keys(shortMap), ...Object.keys(longMap)]);
  const combined: TendanceAlert[] = [];

  allKeys.forEach((key) => {
    const isShort = !!shortMap[key];
    const isLong = !!longMap[key];
    const base = shortMap[key] ?? longMap[key];
    const tag: 'court' | 'long' | 'both' = isShort && isLong ? 'both' : isShort ? 'court' : 'long';
    const zMoy = isLong ? longMap[key].zMoy : null;
    const zScores = isLong ? longMap[key].zScores : null;
    const weeks4 = isLong ? longMap[key].weeks4 : null;
    const streak = computeConsecutiveWeeks(key, week, allWeeks, seuils);
    const ecart = base.ecart !== undefined ? base.ecart : (base.evol - base.mean);
    const z = isShort ? (shortMap[key].z ?? 0) : (base.z ?? 0);
    combined.push({ ...base, tag, zMoy, zScores, weeks4, streak, ecart, z });
  });

  combined.sort((a, b) => {
    const aPos = a.caEnJeu >= 0;
    const bPos = b.caEnJeu >= 0;
    if (aPos && !bPos) return -1;
    if (!aPos && bPos) return 1;
    if (aPos && bPos) return b.caEnJeu - a.caEnJeu;
    return a.caEnJeu - b.caEnJeu;
  });

  return {
    alerts: combined,
    weeks4: long.weeks4,
    dateDebut: short.dateDebut ?? long.dateDebut,
    semaine: week,
    nbCourt: short.alerts.length,
    nbLong: long.alerts.length,
  };
}

// ─── Autres U : fonctions de calcul ─────────────────────────────────────────
function computeSageauFamStats(week: number): Record<string, { mean: number; sigma: number }> {
  const rows26 = rawDataFamilleSageau.filter((r) => r.annee === 2026 && r.semaine === week);
  const rows25 = rawDataFamilleSageau.filter((r) => r.annee === 2025 && r.semaine === week);

  const idx25: Record<string, CaRow> = {};
  rows25.forEach((r) => { idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`] = r; });

  const famEvols: Record<string, number[]> = {};
  rows26.forEach((r) => {
    const r25 = idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`];
    if (!r25 || r25.ca === 0) return;
    const fk = `${r.secteur}||${r.famille_caisse}`;
    if (!famEvols[fk]) famEvols[fk] = [];
    famEvols[fk].push((r.ca - r25.ca) / r25.ca);
  });

  const famStats: Record<string, { mean: number; sigma: number }> = {};
  Object.entries(famEvols).forEach(([fk, vals]) => {
    if (vals.length < 3) return;
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    const sigma = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length);
    if (sigma === 0) return;
    famStats[fk] = { mean, sigma };
  });
  return famStats;
}

function computeAutresZForWeek(
  week: number,
  magasinsExternes: string[]
): Record<string, TendanceAlert> {
  const famStats = computeSageauFamStats(week);

  const ext26 = rawData.filter(
    (r) => magasinsExternes.includes(r.magasin) && r.famille_caisse !== null && r.annee === 2026 && r.semaine === week
  );
  const ext25 = rawData.filter(
    (r) => magasinsExternes.includes(r.magasin) && r.famille_caisse !== null && r.annee === 2025 && r.semaine === week
  );

  const idx25: Record<string, CaRow> = {};
  ext25.forEach((r) => { idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`] = r; });

  const result: Record<string, TendanceAlert> = {};
  ext26.forEach((r) => {
    const r25 = idx25[`${r.magasin}||${r.secteur}||${r.famille_caisse}`];
    if (!r25 || r25.ca === 0 || !r.famille_caisse) return;
    const fk = `${r.secteur}||${r.famille_caisse}`;
    const stats = famStats[fk];
    if (!stats) return;
    const evol = (r.ca - r25.ca) / r25.ca;
    const ecart = evol - stats.mean;
    const z = ecart / stats.sigma;
    result[`${r.magasin}||${r.secteur}||${r.famille_caisse}`] = {
      magasin: r.magasin, filiere: r.filiere, secteur: r.secteur,
      famille_caisse: r.famille_caisse,
      ca2026: r.ca, ca2025: r25.ca, caEnJeu: r.ca - r25.ca, evol,
      mean: stats.mean, sigma: stats.sigma, ecart, z,
      tag: 'court', zMoy: null, zScores: null, weeks4: null, streak: 1,
    };
  });
  return result;
}

function computeAutresTendancesShort(
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig = DEFAULT_SEUILS
): { alerts: TendanceAlert[] } {
  const zMap = computeAutresZForWeek(week, magasinsExternes);
  const alerts = Object.values(zMap).filter((e) => {
    const resolved = resolveSeuils(seuils, e.secteur, e.famille_caisse);
    return Math.abs(e.z) > resolved.zCourtTerme;
  });
  alerts.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  return { alerts };
}

function computeAutresTendancesLong(
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig = DEFAULT_SEUILS
): { alerts: TendanceAlert[]; weeks: number[] } {
  const allWeeks = getWeeks2026();
  const wIdx = allWeeks.indexOf(week);
  const fenetre = seuils.fenetreGlissante;
  if (wIdx < fenetre - 1) return { alerts: [], weeks: [] };

  const wSlice: number[] = [];
  for (let i = wIdx - (fenetre - 1); i <= wIdx; i++) wSlice.push(allWeeks[i]);

  const zByWeek = wSlice.map((w) => computeAutresZForWeek(w, magasinsExternes));
  const lastWeekData = zByWeek[fenetre - 1];

  const alerts: TendanceAlert[] = [];
  Object.keys(lastWeekData).forEach((key) => {
    const zScores = wSlice.map((_, i) => zByWeek[i][key]?.z);
    if (zScores.some((z) => z === undefined)) return;
    const zMoy = (zScores as number[]).reduce((s, z) => s + z, 0) / fenetre;
    const zW = zScores[fenetre - 1] as number;
    const entry = lastWeekData[key];
    const resolved = resolveSeuils(seuils, entry.secteur, entry.famille_caisse);
    if (Math.abs(zMoy) > resolved.zLongTerme && zW * zMoy > 0) {
      alerts.push({ ...entry, zScores, zMoy, weeks4: wSlice, tag: 'long', streak: 1 });
    }
  });

  alerts.sort((a, b) => (a.zMoy ?? 0) - (b.zMoy ?? 0));
  return { alerts, weeks: wSlice };
}

// Cache streak pour les Autres U
let _autresAlertKeysCacheHash = '';
let _autresAlertKeysCache: Record<string, Set<string>> = {};

function getAutresAlertKeysForWeek(
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig
): Set<string> {
  const hash = JSON.stringify(seuils);
  if (hash !== _autresAlertKeysCacheHash) { _autresAlertKeysCache = {}; _autresAlertKeysCacheHash = hash; }

  const cacheKey = `${week}::${magasinsExternes.sort().join(',')}`;
  if (_autresAlertKeysCache[cacheKey]) return _autresAlertKeysCache[cacheKey];

  const short = computeAutresTendancesShort(week, magasinsExternes, seuils);
  const long = computeAutresTendancesLong(week, magasinsExternes, seuils);
  const keys = new Set([
    ...short.alerts.map((a) => `${a.magasin}||${a.secteur}||${a.famille_caisse}`),
    ...long.alerts.map((a) => `${a.magasin}||${a.secteur}||${a.famille_caisse}`),
  ]);
  _autresAlertKeysCache[cacheKey] = keys;
  return keys;
}

export function computeAutresCombined(
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig = DEFAULT_SEUILS
): AutresUData {
  if (!magasinsExternes || magasinsExternes.length === 0) {
    return { alerts: [], weeks4: [], dateDebut: undefined, semaine: week, nbSurperf: 0 };
  }

  const short = computeAutresTendancesShort(week, magasinsExternes, seuils);
  const long = computeAutresTendancesLong(week, magasinsExternes, seuils);
  const allWeeks = getWeeks2026();
  const wIdx = allWeeks.indexOf(week);

  const getStreak = (key: string): number => {
    let count = 1;
    for (let i = wIdx - 1; i >= 0; i--) {
      const keys = getAutresAlertKeysForWeek(allWeeks[i], magasinsExternes, seuils);
      if (keys.has(key)) count++;
      else break;
    }
    return count;
  };

  const shortMap: Record<string, TendanceAlert> = {};
  short.alerts.forEach((a) => { shortMap[`${a.magasin}||${a.secteur}||${a.famille_caisse}`] = a; });
  const longMap: Record<string, TendanceAlert> = {};
  long.alerts.forEach((a) => { longMap[`${a.magasin}||${a.secteur}||${a.famille_caisse}`] = a; });

  const allKeys = new Set([...Object.keys(shortMap), ...Object.keys(longMap)]);
  const combined: TendanceAlert[] = [];

  allKeys.forEach((key) => {
    const isShort = !!shortMap[key];
    const isLong = !!longMap[key];
    const base = shortMap[key] ?? longMap[key];
    const tag: 'court' | 'long' | 'both' = isShort && isLong ? 'both' : isShort ? 'court' : 'long';
    const zMoy = isLong ? longMap[key].zMoy : null;
    const zScores = isLong ? longMap[key].zScores : null;
    const weeks4 = isLong ? longMap[key].weeks4 : null;
    const streak = getStreak(key);
    const ecart = base.ecart;
    const z = isShort ? (shortMap[key].z ?? 0) : (base.z ?? 0);
    combined.push({ ...base, tag, zMoy, zScores, weeks4, streak, ecart, z });
  });

  combined.sort((a, b) => {
    const aPos = a.caEnJeu >= 0;
    const bPos = b.caEnJeu >= 0;
    if (aPos && !bPos) return -1;
    if (!aPos && bPos) return 1;
    if (aPos && bPos) return b.caEnJeu - a.caEnJeu;
    return a.caEnJeu - b.caEnJeu;
  });

  const dateDebut = rawData.find((r) => r.annee === 2026 && r.semaine === week)?.date_debut;
  const nbSurperf = combined.filter((a) => a.caEnJeu >= 0 && a.streak >= seuils.streakOrange).length;

  return {
    alerts: combined,
    weeks4: long.weeks,
    dateDebut,
    semaine: week,
    nbSurperf,
  };
}

// ─── Ré-export des helpers partagés ──────────────────────────────────────────
export { getWeeks2026, formatDateRange };

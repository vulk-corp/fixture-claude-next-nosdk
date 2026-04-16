import type { CaRow, TendanceAlert, TendancesData, AutresUData, SeuilsConfig } from './types';
import { DEFAULT_SEUILS, resolveSeuils } from './types';
import { getWeeks2026, formatDateRange, MAGASINS_SAGEAU } from './calculations';

// ─── Extraction secteurs / familles depuis rawData ───────────────────────────
export function getAllSecteurs(rawData: CaRow[]): string[] {
  return [...new Set(rawData.filter((r) => r.secteur).map((r) => r.secteur!))].sort();
}

export function getSecteurFamilles(rawData: CaRow[]): Record<string, string[]> {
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
  const abs  = Math.abs(n);
  const sign = n >= 0 ? '+' : '−';
  if (abs >= 1_000_000) return sign + (abs / 1_000_000).toFixed(1).replace('.', ',') + ' M€';
  if (abs >= 1_000) return sign + Math.round(abs / 1_000).toLocaleString('fr-FR') + ' k€';
  return sign + Math.round(abs).toLocaleString('fr-FR') + ' €';
}

// ─── Empreinte des données (invalide le cache streak si nouvelles semaines) ──
function dataFingerprint(rawData: CaRow[]): string {
  let maxAnnee = 0, maxSemaine = 0;
  for (const r of rawData) {
    if (r.annee > maxAnnee || (r.annee === maxAnnee && r.semaine > maxSemaine)) {
      maxAnnee = r.annee;
      maxSemaine = r.semaine;
    }
  }
  return `${maxAnnee}-${maxSemaine}`;
}

// ─── Court terme : Z-score semaine courante, |Z| > seuil ───────────────────
function computeTendances(
  rawDataFamilleSageau: CaRow[],
  week: number,
  seuils: SeuilsConfig = DEFAULT_SEUILS,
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
    const fk   = `${e.secteur}||${e.famille_caisse}`;
    const vals = famStats[fk];
    if (!vals || vals.length < 3) return;
    const mean  = vals.reduce((s, v) => s + v, 0) / vals.length;
    const sigma = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length);
    if (sigma === 0) return;
    const ecart    = e.evol - mean;
    const z        = ecart / sigma;
    const resolved = resolveSeuils(seuils, e.secteur, e.famille_caisse);
    if (Math.abs(z) > resolved.zCourtTerme) {
      alerts.push({ ...e, mean, sigma, ecart, z, tag: 'court', zMoy: null, zScores: null, weeks4: null, streak: 1 });
    }
  });

  alerts.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  const dateDebut = rows26[0]?.date_debut;
  return { alerts, dateDebut };
}

// ─── Z-score par semaine (calcul brut, sans seuil) ───────────────────────────
function computeZForWeek(rawDataFamilleSageau: CaRow[], week: number): Record<string, TendanceAlert> {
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
    const fk   = `${e.secteur}||${e.famille_caisse}`;
    const vals = famStats[fk];
    if (!vals || vals.length < 3) return;
    const mean  = vals.reduce((s, v) => s + v, 0) / vals.length;
    const sigma = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length);
    if (sigma === 0) return;
    const ecart = e.evol - mean;
    const z     = ecart / sigma;
    result[`${e.magasin}||${e.secteur}||${e.famille_caisse}`] = {
      ...e, mean, sigma, ecart, z, tag: 'long', zMoy: null, zScores: null, weeks4: null, streak: 1,
    };
  });
  return result;
}

// ─── Long terme : Z moyen sur fenêtre glissante ──────────────────────────────
function computeSuiviTendances(
  rawDataFamilleSageau: CaRow[],
  allWeeks: number[],
  week: number,
  seuils: SeuilsConfig = DEFAULT_SEUILS,
): { alerts: TendanceAlert[]; weeks4: number[]; dateDebut: string | undefined } {
  const wIdx   = allWeeks.indexOf(week);
  const fenetre = seuils.fenetreGlissante;
  if (wIdx < fenetre - 1) return { alerts: [], weeks4: [], dateDebut: undefined };

  const wSlice: number[] = [];
  for (let i = wIdx - (fenetre - 1); i <= wIdx; i++) wSlice.push(allWeeks[i]);

  const zByWeek      = wSlice.map((w) => computeZForWeek(rawDataFamilleSageau, w));
  const lastWeekData = zByWeek[fenetre - 1];

  const alerts: TendanceAlert[] = [];
  Object.keys(lastWeekData).forEach((key) => {
    const zScores = wSlice.map((_, i) => zByWeek[i][key]?.z);
    if (zScores.some((z) => z === undefined)) return;
    const zMoy     = (zScores as number[]).reduce((s, z) => s + z, 0) / fenetre;
    const zW       = zScores[fenetre - 1] as number;
    const entry    = lastWeekData[key];
    const resolved = resolveSeuils(seuils, entry.secteur, entry.famille_caisse);
    if (Math.abs(zMoy) > resolved.zLongTerme && zW * zMoy > 0) {
      alerts.push({ ...entry, zScores, zMoy, weeks4: wSlice, tag: 'long', streak: 1 });
    }
  });

  alerts.sort((a, b) => (a.zMoy ?? 0) - (b.zMoy ?? 0));
  const dateDebut = rawDataFamilleSageau.find((r) => r.annee === 2026 && r.semaine === week)?.date_debut;
  return { alerts, weeks4: wSlice, dateDebut };
}

// ─── Cache streak (invalidé si seuils ou données changent) ──────────────────
let _seuilsHash   = '';
let _dataFp       = '';
let _alertKeysCache: Record<number, Set<string>> = {};

function getAlertKeysForWeek(
  rawDataFamilleSageau: CaRow[],
  allWeeks: number[],
  week: number,
  seuils: SeuilsConfig,
  fingerprint: string,
): Set<string> {
  const seuilsHash = JSON.stringify(seuils);
  if (seuilsHash !== _seuilsHash || fingerprint !== _dataFp) {
    _alertKeysCache  = {};
    _seuilsHash      = seuilsHash;
    _dataFp          = fingerprint;
  }
  if (_alertKeysCache[week]) return _alertKeysCache[week];

  const short = computeTendances(rawDataFamilleSageau, week, seuils);
  const long  = computeSuiviTendances(rawDataFamilleSageau, allWeeks, week, seuils);
  const keys  = new Set([
    ...short.alerts.map((a) => `${a.magasin}||${a.secteur}||${a.famille_caisse}`),
    ...long.alerts.map((a) => `${a.magasin}||${a.secteur}||${a.famille_caisse}`),
  ]);
  _alertKeysCache[week] = keys;
  return keys;
}

function computeConsecutiveWeeks(
  rawDataFamilleSageau: CaRow[],
  allWeeks: number[],
  key: string,
  currentWeek: number,
  seuils: SeuilsConfig,
  fingerprint: string,
): number {
  const idx = allWeeks.indexOf(currentWeek);
  let count = 1;
  for (let i = idx - 1; i >= 0; i--) {
    const keys = getAlertKeysForWeek(rawDataFamilleSageau, allWeeks, allWeeks[i], seuils, fingerprint);
    if (keys.has(key)) count++;
    else break;
  }
  return count;
}

// ─── Combined : court + long, avec streak ─────────────────────────────────────
export function computeCombinedTendances(
  rawData: CaRow[],
  week: number,
  seuils: SeuilsConfig = DEFAULT_SEUILS,
): TendancesData {
  const rawDataFamilleSageau = rawData.filter(
    (r) => MAGASINS_SAGEAU.includes(r.magasin) && r.famille_caisse !== null
  );
  const allWeeks   = getWeeks2026(rawData);
  const fingerprint = dataFingerprint(rawData);

  const short = computeTendances(rawDataFamilleSageau, week, seuils);
  const long  = computeSuiviTendances(rawDataFamilleSageau, allWeeks, week, seuils);

  const shortMap: Record<string, TendanceAlert> = {};
  short.alerts.forEach((a) => { shortMap[`${a.magasin}||${a.secteur}||${a.famille_caisse}`] = a; });

  const longMap: Record<string, TendanceAlert> = {};
  long.alerts.forEach((a) => { longMap[`${a.magasin}||${a.secteur}||${a.famille_caisse}`] = a; });

  const allKeys = new Set([...Object.keys(shortMap), ...Object.keys(longMap)]);
  const combined: TendanceAlert[] = [];

  allKeys.forEach((key) => {
    const isShort = !!shortMap[key];
    const isLong  = !!longMap[key];
    const base    = shortMap[key] ?? longMap[key];
    const tag: 'court' | 'long' | 'both' = isShort && isLong ? 'both' : isShort ? 'court' : 'long';
    const zMoy    = isLong ? longMap[key].zMoy    : null;
    const zScores = isLong ? longMap[key].zScores : null;
    const weeks4  = isLong ? longMap[key].weeks4  : null;
    const streak  = computeConsecutiveWeeks(rawDataFamilleSageau, allWeeks, key, week, seuils, fingerprint);
    const ecart   = base.ecart !== undefined ? base.ecart : (base.evol - base.mean);
    const z       = isShort ? (shortMap[key].z ?? 0) : (base.z ?? 0);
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

// ─── Autres U ────────────────────────────────────────────────────────────────

function computeSageauFamStats(
  rawDataFamilleSageau: CaRow[],
  week: number,
): Record<string, { mean: number; sigma: number }> {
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
    const mean  = vals.reduce((s, v) => s + v, 0) / vals.length;
    const sigma = Math.sqrt(vals.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / vals.length);
    if (sigma === 0) return;
    famStats[fk] = { mean, sigma };
  });
  return famStats;
}

function computeAutresZForWeek(
  rawData: CaRow[],
  rawDataFamilleSageau: CaRow[],
  week: number,
  magasinsExternes: string[],
): Record<string, TendanceAlert> {
  const famStats = computeSageauFamStats(rawDataFamilleSageau, week);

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
    const fk    = `${r.secteur}||${r.famille_caisse}`;
    const stats = famStats[fk];
    if (!stats) return;
    const evol  = (r.ca - r25.ca) / r25.ca;
    const ecart = evol - stats.mean;
    const z     = ecart / stats.sigma;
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
  rawData: CaRow[],
  rawDataFamilleSageau: CaRow[],
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig = DEFAULT_SEUILS,
): { alerts: TendanceAlert[] } {
  const zMap   = computeAutresZForWeek(rawData, rawDataFamilleSageau, week, magasinsExternes);
  const alerts = Object.values(zMap).filter((e) => {
    const resolved = resolveSeuils(seuils, e.secteur, e.famille_caisse);
    return Math.abs(e.z) > resolved.zCourtTerme;
  });
  alerts.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  return { alerts };
}

function computeAutresTendancesLong(
  rawData: CaRow[],
  rawDataFamilleSageau: CaRow[],
  allWeeks: number[],
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig = DEFAULT_SEUILS,
): { alerts: TendanceAlert[]; weeks: number[] } {
  const wIdx    = allWeeks.indexOf(week);
  const fenetre = seuils.fenetreGlissante;
  if (wIdx < fenetre - 1) return { alerts: [], weeks: [] };

  const wSlice: number[] = [];
  for (let i = wIdx - (fenetre - 1); i <= wIdx; i++) wSlice.push(allWeeks[i]);

  const zByWeek      = wSlice.map((w) => computeAutresZForWeek(rawData, rawDataFamilleSageau, w, magasinsExternes));
  const lastWeekData = zByWeek[fenetre - 1];

  const alerts: TendanceAlert[] = [];
  Object.keys(lastWeekData).forEach((key) => {
    const zScores = wSlice.map((_, i) => zByWeek[i][key]?.z);
    if (zScores.some((z) => z === undefined)) return;
    const zMoy     = (zScores as number[]).reduce((s, z) => s + z, 0) / fenetre;
    const zW       = zScores[fenetre - 1] as number;
    const entry    = lastWeekData[key];
    const resolved = resolveSeuils(seuils, entry.secteur, entry.famille_caisse);
    if (Math.abs(zMoy) > resolved.zLongTerme && zW * zMoy > 0) {
      alerts.push({ ...entry, zScores, zMoy, weeks4: wSlice, tag: 'long', streak: 1 });
    }
  });

  alerts.sort((a, b) => (a.zMoy ?? 0) - (b.zMoy ?? 0));
  return { alerts, weeks: wSlice };
}

// Cache streak pour les Autres U
let _autresSeuilsHash  = '';
let _autresDataFp      = '';
let _autresAlertKeysCache: Record<string, Set<string>> = {};

function getAutresAlertKeysForWeek(
  rawData: CaRow[],
  rawDataFamilleSageau: CaRow[],
  allWeeks: number[],
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig,
  fingerprint: string,
): Set<string> {
  const seuilsHash = JSON.stringify(seuils);
  if (seuilsHash !== _autresSeuilsHash || fingerprint !== _autresDataFp) {
    _autresAlertKeysCache = {};
    _autresSeuilsHash     = seuilsHash;
    _autresDataFp         = fingerprint;
  }
  const cacheKey = `${week}::${magasinsExternes.slice().sort().join(',')}`;
  if (_autresAlertKeysCache[cacheKey]) return _autresAlertKeysCache[cacheKey];

  const short = computeAutresTendancesShort(rawData, rawDataFamilleSageau, week, magasinsExternes, seuils);
  const long  = computeAutresTendancesLong(rawData, rawDataFamilleSageau, allWeeks, week, magasinsExternes, seuils);
  const keys  = new Set([
    ...short.alerts.map((a) => `${a.magasin}||${a.secteur}||${a.famille_caisse}`),
    ...long.alerts.map((a) => `${a.magasin}||${a.secteur}||${a.famille_caisse}`),
  ]);
  _autresAlertKeysCache[cacheKey] = keys;
  return keys;
}

export function computeAutresCombined(
  rawData: CaRow[],
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig = DEFAULT_SEUILS,
): AutresUData {
  if (!magasinsExternes || magasinsExternes.length === 0) {
    return { alerts: [], weeks4: [], dateDebut: undefined, semaine: week, nbSurperf: 0 };
  }

  const rawDataFamilleSageau = rawData.filter(
    (r) => MAGASINS_SAGEAU.includes(r.magasin) && r.famille_caisse !== null
  );
  const allWeeks    = getWeeks2026(rawData);
  const fingerprint = dataFingerprint(rawData);
  const wIdx        = allWeeks.indexOf(week);

  const short = computeAutresTendancesShort(rawData, rawDataFamilleSageau, week, magasinsExternes, seuils);
  const long  = computeAutresTendancesLong(rawData, rawDataFamilleSageau, allWeeks, week, magasinsExternes, seuils);

  const getStreak = (key: string): number => {
    let count = 1;
    for (let i = wIdx - 1; i >= 0; i--) {
      const keys = getAutresAlertKeysForWeek(
        rawData, rawDataFamilleSageau, allWeeks, allWeeks[i],
        magasinsExternes, seuils, fingerprint,
      );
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
    const isLong  = !!longMap[key];
    const base    = shortMap[key] ?? longMap[key];
    const tag: 'court' | 'long' | 'both' = isShort && isLong ? 'both' : isShort ? 'court' : 'long';
    const zMoy    = isLong ? longMap[key].zMoy    : null;
    const zScores = isLong ? longMap[key].zScores : null;
    const weeks4  = isLong ? longMap[key].weeks4  : null;
    const streak  = getStreak(key);
    const ecart   = base.ecart;
    const z       = isShort ? (shortMap[key].z ?? 0) : (base.z ?? 0);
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

  const dateDebut  = rawData.find((r) => r.annee === 2026 && r.semaine === week)?.date_debut;
  const nbSurperf  = combined.filter((a) => a.caEnJeu >= 0 && a.streak >= seuils.streakOrange).length;

  return { alerts: combined, weeks4: long.weeks, dateDebut, semaine: week, nbSurperf };
}

// ─── Ré-export des helpers partagés ──────────────────────────────────────────
export { getWeeks2026, formatDateRange };

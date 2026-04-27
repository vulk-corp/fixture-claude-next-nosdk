// Construction des payloads pour les emails digest.
//
// Réutilise les fonctions de calcul existantes (computeDashboard,
// computeCombinedTendances) pour garantir que ce qui est dans l'email
// matche EXACTEMENT ce qui est affiché dans l'app — pas de divergence.

import "server-only";
import type { CaRow, TendanceAlert } from "@/lib/data/types";
import { computeDashboard, computeKpiCounts } from "@/lib/data/calculations";
import { computeCombinedTendances } from "@/lib/data/tendancesCalculations";
import { DEFAULT_SEUILS } from "@/lib/data/types";

/** Données affichées par magasin dans l'email directeur */
export interface MagasinSummary {
  magasin: string;          // nom UPerf (formatable via formatMagasin)
  ca2026: number;
  ca2025: number;
  evol: number;             // ratio
}

export interface DirecteurDigestPayload {
  semaine: number;
  annee: number;
  dateDebut: string;
  /** Magasins du directeur ayant des données pour la semaine N (les autres sont skippés). */
  magasins: MagasinSummary[];
  /** Top tendances à la baisse (scope directeur), max 5, triées par |€ en jeu| desc. */
  topBaisses: TendanceAlert[];
  /** Compteurs scopés. */
  nbTendancesBaisse: number;
  nbSuivisActifs: number;
  /** URL absolue vers le dashboard, prête à coller dans le HTML. */
  dashboardUrl: string;
  unsubscribeUrl: string;
}

export interface AdminDigestPayload {
  semaine: number;
  annee: number;
  dateDebut: string;
  /** Pouls groupement */
  caGroupement2026: number;
  caGroupement2025: number;
  evolGroupement: number;
  /** Comptes magasins par sens d'évolution */
  nbHausse: number;
  nbStable: number;
  nbBaisse: number;
  /** Top 5 tendances à la baisse à l'échelle du groupement */
  topBaissesGroupement: TendanceAlert[];
  /** État des suivis (groupement entier) */
  nbSuivisActifs: number;
  nbSuivisResolusCetteSemaine: number;
  dashboardUrl: string;
  unsubscribeUrl: string;
}

/**
 * Construit le payload pour le digest directeur.
 *
 * @param rawData       toutes les lignes ca_data (groupement entier)
 * @param week          semaine cible
 * @param annee         année cible (généralement 2026)
 * @param scopeUperfNames noms UPerf des magasins du directeur (matche ca_data.magasin)
 * @param nbSuivisActifs nb de tâches suivies actives où le directeur est responsable ou dont le magasin est dans son scope
 * @param baseUrl        URL absolue (ex: "https://zyouane.fr")
 * @param unsubscribeToken token de désabo (pour l'instant on passe par /compte authentifié)
 */
export function buildDirecteurPayload(args: {
  rawData: CaRow[];
  week: number;
  annee: number;
  scopeUperfNames: string[];
  nbSuivisActifs: number;
  baseUrl: string;
}): DirecteurDigestPayload {
  const { rawData, week, annee, scopeUperfNames, nbSuivisActifs, baseUrl } = args;
  const scopeSet = new Set(scopeUperfNames);

  // Tendances scopées
  const tendances = computeCombinedTendances(rawData, week, DEFAULT_SEUILS);
  const scopedAlerts = tendances.alerts.filter((a) => scopeSet.has(a.magasin));
  const baisses = scopedAlerts
    .filter((a) => a.caEnJeu < 0)
    .sort((a, b) => a.caEnJeu - b.caEnJeu); // les plus négatifs en premier
  const topBaisses = baisses.slice(0, 5);
  const nbTendancesBaisse = baisses.length;

  // Données par magasin (CA S{N} 2026 vs S{N} 2025)
  // On agrège ca_data sur les magasins du scope.
  const magasinAgg = new Map<string, { ca2026: number; ca2025: number }>();
  for (const row of rawData) {
    if (!scopeSet.has(row.magasin)) continue;
    if (row.semaine !== week) continue;
    if (row.annee !== 2026 && row.annee !== 2025) continue;
    const e = magasinAgg.get(row.magasin) ?? { ca2026: 0, ca2025: 0 };
    if (row.annee === 2026) e.ca2026 += row.ca;
    else e.ca2025 += row.ca;
    magasinAgg.set(row.magasin, e);
  }

  const magasins: MagasinSummary[] = [];
  for (const mag of scopeUperfNames) {
    const e = magasinAgg.get(mag);
    // Skip si pas de data pour la semaine N (cas magasin pas encore ingéré)
    if (!e || e.ca2026 === 0) continue;
    const evol = e.ca2025 > 0 ? (e.ca2026 - e.ca2025) / e.ca2025 : 0;
    magasins.push({ magasin: mag, ca2026: e.ca2026, ca2025: e.ca2025, evol });
  }

  return {
    semaine: week,
    annee,
    dateDebut: tendances.dateDebut ?? "",
    magasins,
    topBaisses,
    nbTendancesBaisse,
    nbSuivisActifs,
    dashboardUrl: `${baseUrl}/dashboard?semaine=${week}`,
    unsubscribeUrl: `${baseUrl}/compte`,
  };
}

/**
 * Construit le payload pour le digest admin (pilotage groupement).
 */
export function buildAdminPayload(args: {
  rawData: CaRow[];
  week: number;
  annee: number;
  nbSuivisActifs: number;
  nbSuivisResolusCetteSemaine: number;
  baseUrl: string;
}): AdminDigestPayload | null {
  const { rawData, week, annee, nbSuivisActifs, nbSuivisResolusCetteSemaine, baseUrl } = args;
  const dash = computeDashboard(rawData, week);
  if (!dash) return null;

  const nbHausse = dash.stores.filter((s) => s.evolMag > 0.005).length;
  const nbBaisse = dash.stores.filter((s) => s.evolMag < -0.005).length;
  const nbStable = dash.stores.length - nbHausse - nbBaisse;

  const tendances = computeCombinedTendances(rawData, week, DEFAULT_SEUILS);
  const baisses = tendances.alerts
    .filter((a) => a.caEnJeu < 0)
    .sort((a, b) => a.caEnJeu - b.caEnJeu);
  const topBaissesGroupement = baisses.slice(0, 5);

  // computeKpiCounts pour double-check (et pour usage futur si on veut le KPI tendancesALaBaisse)
  void computeKpiCounts(rawData, week, null);

  return {
    semaine: week,
    annee,
    dateDebut: dash.dateDebut,
    caGroupement2026: dash.caGrp2026,
    caGroupement2025: dash.caGrp2025,
    evolGroupement: dash.evolGrp,
    nbHausse,
    nbStable,
    nbBaisse,
    topBaissesGroupement,
    nbSuivisActifs,
    nbSuivisResolusCetteSemaine,
    dashboardUrl: `${baseUrl}/dashboard?semaine=${week}`,
    unsubscribeUrl: `${baseUrl}/compte`,
  };
}

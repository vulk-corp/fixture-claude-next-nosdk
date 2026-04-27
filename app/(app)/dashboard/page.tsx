import { getAllCaData } from "@/lib/data/ca-repository";
import {
  getWeeks2026,
  getLatestWeek,
  computeDashboard,
  computeKpiCounts,
  formatDateRange,
} from "@/lib/data/calculations";
import { computeCombinedTendances } from "@/lib/data/tendancesCalculations";
import { getSeuils } from "@/app/actions/seuils";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/require-role";
import { getUserMagasinsScope, formatScopeLabel } from "@/lib/auth/scope";
import { getFreshnessState } from "@/lib/data/freshness";
import WeekPicker from "@/components/ui/WeekPicker";
import KpiCard from "@/components/dashboard/KpiCard";
import CaGroupement from "@/components/dashboard/CaGroupement";
import MagasinsTable, { type MagasinActivity } from "@/components/dashboard/MagasinsTable";
import DataFreshnessBadge from "@/components/shared/DataFreshnessBadge";
import PageGuide from "@/components/help/PageGuide";
import { DASHBOARD_KPIS, DASHBOARD_GUIDE } from "@/lib/help/dashboard";

interface PageProps {
  searchParams: Promise<{ semaine?: string }>;
}

export default async function DashboardPage({ searchParams }: PageProps) {
  // Garde-fou : les uploaders n'ont rien à faire sur le dashboard.
  // (La sidebar masque déjà l'entrée, mais on bloque aussi l'accès URL direct.)
  const { profile } = await requireRole(["admin", "directeur"]);
  const params = await searchParams;

  // ── Données CA + seuils + fraîcheur + scope user en parallèle ────────────
  const [rawData, seuils, freshness, scope] = await Promise.all([
    getAllCaData(),
    getSeuils(),
    getFreshnessState(),
    getUserMagasinsScope(profile.id, profile.role),
  ]);
  const canImport = profile.role === "admin";

  // ── Semaine sélectionnée ──────────────────────────────────────────────────
  const weeks        = getWeeks2026(rawData);
  const latest       = getLatestWeek(rawData);
  const selectedWeek = params.semaine ? Number(params.semaine) : latest;
  const safeWeek     = weeks.includes(selectedWeek) ? selectedWeek : latest;

  // ── Data computation ──────────────────────────────────────────────────────
  // NB: KPI scope appliqué uniquement pour directeur (scope !== null).
  //     Admin → scope = null → comportement historique (groupement entier).
  //     `performancesNotables` = Benchmark Autres U, non scopé par design.
  const data = computeDashboard(rawData, safeWeek);
  const kpi  = computeKpiCounts(rawData, safeWeek, scope?.uperfNames ?? null);

  // ── Suivi count depuis Supabase (scopé sur magasins du user si directeur) ─
  // Côté RLS : un directeur ne voit déjà que les suivis de ses magasins (policy
  // directeur_read_own_suivi). Le count retourné ici est donc déjà scopé pour lui.
  // Pour un admin, on voit tout → count global, cohérent avec le label "sur le groupement".
  let tachesSuivies = 0;
  const suivisByMagasin: Record<string, number> = {};
  try {
    const supabase = await createClient();
    // count: "estimated" au lieu de "exact" — Postgres utilise pg_class.reltuples
    // (ANALYZE-based) au lieu d'un COUNT(*) full scan. Suffit pour un KPI "Tâches
    // suivies" affiché en gros chiffre ; pas besoin d'être au suivi près.
    const { data: suivisRows, count } = await supabase
      .from("suivis")
      .select("magasin", { count: "estimated" })
      .eq("statut", "actif");
    tachesSuivies = count ?? 0;
    (suivisRows ?? []).forEach((r: { magasin: string }) => {
      suivisByMagasin[r.magasin] = (suivisByMagasin[r.magasin] ?? 0) + 1;
    });
  } catch {
    tachesSuivies = 0;
  }

  // ── Agrégation des tendances court/long par magasin ───────────────────────
  const tendances = computeCombinedTendances(rawData, safeWeek, seuils);
  const activityByMagasin: Record<string, MagasinActivity> = {};
  tendances.alerts.forEach((a) => {
    const entry = activityByMagasin[a.magasin] ?? { suivis: 0, court: 0, long: 0 };
    if (a.tag === "court" || a.tag === "both") entry.court++;
    if (a.tag === "long"  || a.tag === "both") entry.long++;
    activityByMagasin[a.magasin] = entry;
  });
  Object.entries(suivisByMagasin).forEach(([magasin, nb]) => {
    const entry = activityByMagasin[magasin] ?? { suivis: 0, court: 0, long: 0 };
    entry.suivis = nb;
    activityByMagasin[magasin] = entry;
  });

  if (!data) {
    return (
      <div className="text-text-muted text-sm">
        Aucune donnée pour la semaine {safeWeek}.
      </div>
    );
  }

  const dateRange = formatDateRange(data.dateDebut, safeWeek);

  // Libellé contextuel sous chaque KPI (ex: "sur mes 3 magasins" / "sur le groupement").
  const scopeLabel = formatScopeLabel(scope);

  return (
    <div className="space-y-5">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-[22px] font-bold tracking-[-0.03em] text-text-primary">
            Tableau de bord
          </h1>
          <DataFreshnessBadge state={freshness} canImport={canImport} />
        </div>
        <div className="flex items-center gap-2.5">
          <PageGuide guide={DASHBOARD_GUIDE} />
          {/* Pas de <Suspense> autour du WeekPicker : la page est déjà
              dynamique (cookies Supabase via le layout), donc l'opt-out
              de useSearchParams() n'a pas d'effet. Le Suspense créait
              juste une frontière de streaming → 2 RSC payloads au lieu
              d'1 sur chaque navigation. */}
          <WeekPicker
            weeks={weeks}
            selectedWeek={safeWeek}
            dateRange={dateRange}
          />
        </div>
      </div>

      {/* ── KPI cards ───────────────────────────────────────────────────────
          Layout Mockup A : 2 cards "scope magasins" à gauche (Tendances à la
          baisse + Tâches suivies) séparées par un filet vertical du 3e KPI
          "Benchmark Autres U" à droite. La distinction mes-magasins /
          benchmark-externe doit être lisible à l'œil nu.
          ──────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-[2fr_auto_1fr] items-stretch gap-0">
        {/* Panel gauche : 2 cards scopées */}
        <div className="grid grid-cols-2 gap-3.5">
          <KpiCard
            variant="danger"
            label="Tendances à la baisse"
            count={kpi.tendancesALaBaisse}
            subtitle={scopeLabel}
            destLabel="Tendances"
            destHref={`/tendances?semaine=${safeWeek}&filtre=baisse`}
            helpDef={DASHBOARD_KPIS.tendancesBaisse}
          />
          <KpiCard
            variant="brand"
            label="Tâches suivies"
            count={tachesSuivies}
            subtitle={scopeLabel}
            destLabel="Suivi"
            destHref="/suivi"
            helpDef={DASHBOARD_KPIS.tachesSuivies}
          />
        </div>

        {/* Séparateur vertical */}
        <div className="w-px bg-border mx-6" aria-hidden="true" />

        {/* Panel droit : benchmark externe (non scopé) */}
        <KpiCard
          variant="success"
          label="Benchmark Autres U"
          count={kpi.performancesNotables}
          subtitle="benchmark externe"
          destLabel="Autres U"
          destHref={`/tendances/autres-u?semaine=${safeWeek}`}
          helpDef={DASHBOARD_KPIS.benchmarkAutresU}
        />
      </div>

      {/* ── CA Groupement ──────────────────────────────────────────────────── */}
      <CaGroupement
        semaine={safeWeek}
        ca2026={data.caGrp2026}
        ca2025={data.caGrp2025}
        evolGrp={data.evolGrp}
        sparkline={data.sparkline}
      />

      {/* ── Tableau magasins ───────────────────────────────────────────────── */}
      <MagasinsTable
        stores={data.stores}
        semaine={safeWeek}
        activityByMagasin={activityByMagasin}
      />
    </div>
  );
}

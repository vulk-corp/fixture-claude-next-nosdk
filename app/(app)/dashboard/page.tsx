import { Suspense } from "react";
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
import WeekPicker from "@/components/ui/WeekPicker";
import KpiCard from "@/components/dashboard/KpiCard";
import CaGroupement from "@/components/dashboard/CaGroupement";
import MagasinsTable, { type MagasinActivity } from "@/components/dashboard/MagasinsTable";

interface PageProps {
  searchParams: Promise<{ semaine?: string }>;
}

export default async function DashboardPage({ searchParams }: PageProps) {
  const params = await searchParams;

  // ── Données CA + seuils en parallèle ───────────────────────────────────────
  const [rawData, seuils] = await Promise.all([getAllCaData(), getSeuils()]);

  // ── Semaine sélectionnée ──────────────────────────────────────────────────
  const weeks        = getWeeks2026(rawData);
  const latest       = getLatestWeek(rawData);
  const selectedWeek = params.semaine ? Number(params.semaine) : latest;
  const safeWeek     = weeks.includes(selectedWeek) ? selectedWeek : latest;

  // ── Data computation ──────────────────────────────────────────────────────
  const data = computeDashboard(rawData, safeWeek);
  const kpi  = computeKpiCounts(rawData, safeWeek);

  // ── Suivi count depuis Supabase (0 par défaut si table absente) ───────────
  let tachesSuivies = 0;
  const suivisByMagasin: Record<string, number> = {};
  try {
    const supabase = await createClient();
    const { data: suivisRows, count } = await supabase
      .from("suivis")
      .select("magasin", { count: "exact" })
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

  return (
    <div className="space-y-5">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-bold tracking-[-0.03em] text-text-primary">
          Tableau de bord
        </h1>
        <Suspense fallback={<div className="w-[260px] h-10 bg-border animate-pulse rounded-[9px]" />}>
          <WeekPicker
            weeks={weeks}
            selectedWeek={safeWeek}
            dateRange={dateRange}
          />
        </Suspense>
      </div>

      {/* ── KPI cards ──────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-3.5">
        <KpiCard
          variant="danger"
          label="Tendances à la baisse"
          count={kpi.tendancesALaBaisse}
          destLabel="Tendances"
          destHref={`/tendances?semaine=${safeWeek}&filtre=baisse`}
        />
        <KpiCard
          variant="success"
          label="Performances notables"
          count={kpi.performancesNotables}
          destLabel="Tendances"
          destHref={`/tendances?semaine=${safeWeek}&filtre=hausse`}
        />
        <KpiCard
          variant="brand"
          label="Tâches suivies"
          count={tachesSuivies}
          destLabel="Suivi"
          destHref="/suivi"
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

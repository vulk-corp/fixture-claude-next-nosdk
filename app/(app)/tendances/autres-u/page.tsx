import { Suspense } from "react";
import { getAllCaData } from "@/lib/data/ca-repository";
import { computeAutresCombined, getWeeks2026, formatDateRange } from "@/lib/data/tendancesCalculations";
import { MAGASINS_EXTERNES_DEFAULT } from "@/lib/data/calculations";
import { getSeuils } from "@/app/actions/seuils";
import { requireRole } from "@/lib/auth/require-role";
import { getFreshnessState } from "@/lib/data/freshness";
import AutresUView from "@/components/tendances/AutresUView";

interface PageProps {
  searchParams: Promise<{ semaine?: string }>;
}

export default async function AutresUPage({ searchParams }: PageProps) {
  const { profile } = await requireRole(["admin", "directeur"]);
  const params  = await searchParams;
  const [rawData, seuils, freshness] = await Promise.all([
    getAllCaData(),
    getSeuils(),
    getFreshnessState(),
  ]);

  const weeks      = getWeeks2026(rawData);
  const latestWeek = weeks[weeks.length - 1];
  const semaine    = params.semaine ? parseInt(params.semaine, 10) : latestWeek;
  const week       = weeks.includes(semaine) ? semaine : latestWeek;

  const data      = computeAutresCombined(rawData, week, MAGASINS_EXTERNES_DEFAULT, seuils);
  const dateRange = data.dateDebut
    ? formatDateRange(data.dateDebut, week)
    : `Semaine ${week}`;

  const canImport = profile.role === "admin";

  return (
    <Suspense fallback={<div className="flex-1 flex items-center justify-center text-text-dim">Chargement…</div>}>
      <AutresUView
        data={data}
        weeks={weeks}
        dateRange={dateRange}
        freshness={freshness}
        canImport={canImport}
      />
    </Suspense>
  );
}

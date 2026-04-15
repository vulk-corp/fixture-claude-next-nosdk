import { Suspense } from "react";
import { getWeeks2026, formatDateRange } from "@/lib/data/tendancesCalculations";
import { computeDashboard } from "@/lib/data/calculations";
import SuiviView from "@/components/suivi/SuiviView";

interface PageProps {
  searchParams: Promise<{ semaine?: string }>;
}

export default async function SuiviPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const weeks = getWeeks2026();
  const latestWeek = weeks[weeks.length - 1];
  const semaine = params.semaine ? parseInt(params.semaine, 10) : latestWeek;
  const safeWeek = weeks.includes(semaine) ? semaine : latestWeek;

  const dashData = computeDashboard(safeWeek);
  const dateRange = dashData
    ? formatDateRange(dashData.dateDebut, safeWeek)
    : `Semaine ${safeWeek}`;

  return (
    <SuiviView
      weeks={weeks}
      selectedWeek={safeWeek}
      dateRange={dateRange}
    />
  );
}

import { Suspense } from "react";
import { getAllCaData } from "@/lib/data/ca-repository";
import { getWeeks2026, formatDateRange } from "@/lib/data/tendancesCalculations";
import { computeDashboard } from "@/lib/data/calculations";
import { requireRole } from "@/lib/auth/require-role";
import { getFreshnessState } from "@/lib/data/freshness";
import { listSuivis } from "@/app/actions/suivi";
import { mapVSuivisToSuiviItems } from "@/lib/data/suivi-mapper";
import SuiviView from "@/components/suivi/SuiviView";

interface PageProps {
  searchParams: Promise<{ semaine?: string }>;
}

export default async function SuiviPage({ searchParams }: PageProps) {
  const { profile } = await requireRole(["admin", "directeur"]);
  const params  = await searchParams;
  const [rawData, freshness, suivisRes] = await Promise.all([
    getAllCaData(),
    getFreshnessState(),
    listSuivis(),
  ]);

  const weeks      = getWeeks2026(rawData);
  const latestWeek = weeks[weeks.length - 1];
  const semaine    = params.semaine ? parseInt(params.semaine, 10) : latestWeek;
  const safeWeek   = weeks.includes(semaine) ? semaine : latestWeek;

  const dashData  = computeDashboard(rawData, safeWeek);
  const dateRange = dashData
    ? formatDateRange(dashData.dateDebut, safeWeek)
    : `Semaine ${safeWeek}`;

  const canImport = profile.role === "admin";

  // En cas d'erreur RLS ou réseau, on affiche une liste vide plutôt que de casser la page.
  const initialSuivis = "ok" in suivisRes ? mapVSuivisToSuiviItems(suivisRes.data) : [];

  return (
    <SuiviView
      weeks={weeks}
      selectedWeek={safeWeek}
      dateRange={dateRange}
      freshness={freshness}
      canImport={canImport}
      initialSuivis={initialSuivis}
      currentUserId={profile.id}
    />
  );
}

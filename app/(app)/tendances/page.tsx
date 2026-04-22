import { Suspense } from "react";
import { getAllCaData } from "@/lib/data/ca-repository";
import { computeCombinedTendances, getWeeks2026, formatDateRange } from "@/lib/data/tendancesCalculations";
import { getSeuils } from "@/app/actions/seuils";
import { requireRole } from "@/lib/auth/require-role";
import { getFreshnessState } from "@/lib/data/freshness";
import { listActiveSuivisKeys } from "@/app/actions/suivi";
import TendancesView from "@/components/tendances/TendancesView";

interface PageProps {
  searchParams: Promise<{ semaine?: string }>;
}

export default async function TendancesPage({ searchParams }: PageProps) {
  const { profile } = await requireRole(["admin", "directeur"]);
  const params  = await searchParams;
  const [rawData, seuils, freshness, suivisKeysRes] = await Promise.all([
    getAllCaData(),
    getSeuils(),
    getFreshnessState(),
    listActiveSuivisKeys(),
  ]);

  const weeks      = getWeeks2026(rawData);
  const latestWeek = weeks[weeks.length - 1];
  const semaine    = params.semaine ? parseInt(params.semaine, 10) : latestWeek;
  const week       = weeks.includes(semaine) ? semaine : latestWeek;

  const data      = computeCombinedTendances(rawData, week, seuils);
  const dateRange = data.dateDebut
    ? formatDateRange(data.dateDebut, week)
    : `Semaine ${week}`;

  const canImport = profile.role === "admin";

  // key composite (magasin||secteur||famille_caisse) → suiviId
  // Fallback silencieux sur {} en cas d'erreur (RLS/réseau).
  const initialSuivisKeys = "ok" in suivisKeysRes ? suivisKeysRes.data : {};

  return (
    <Suspense fallback={<div className="flex-1 flex items-center justify-center text-text-dim">Chargement…</div>}>
      <TendancesView
        data={data}
        weeks={weeks}
        dateRange={dateRange}
        freshness={freshness}
        canImport={canImport}
        initialSuivisKeys={initialSuivisKeys}
        currentUserId={profile.id}
      />
    </Suspense>
  );
}

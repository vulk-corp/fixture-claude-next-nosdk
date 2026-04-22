import { Suspense } from "react";
import { getAllCaData } from "@/lib/data/ca-repository";
import { computeAutresCombined, getWeeks2026, formatDateRange } from "@/lib/data/tendancesCalculations";
import { MAGASINS_EXTERNES_DEFAULT } from "@/lib/data/calculations";
import { getSeuils } from "@/app/actions/seuils";
import { requireRole } from "@/lib/auth/require-role";
import { getFreshnessState } from "@/lib/data/freshness";
import { listActiveSuivisKeys } from "@/app/actions/suivi";
import AutresUView from "@/components/tendances/AutresUView";

interface PageProps {
  searchParams: Promise<{ semaine?: string }>;
}

export default async function AutresUPage({ searchParams }: PageProps) {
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

  const data      = computeAutresCombined(rawData, week, MAGASINS_EXTERNES_DEFAULT, seuils);
  const dateRange = data.dateDebut
    ? formatDateRange(data.dateDebut, week)
    : `Semaine ${week}`;

  const canImport = profile.role === "admin";

  // key composite (magasin||secteur||famille_caisse) → suiviId
  // Même source que /tendances : listActiveSuivisKeys renvoie TOUS les suivis
  // actifs visibles par l'user (RLS), y compris ceux sur Autres U (partagés).
  // Fallback silencieux sur {} en cas d'erreur.
  const initialSuivisKeys = "ok" in suivisKeysRes ? suivisKeysRes.data : {};

  return (
    <Suspense fallback={<div className="flex-1 flex items-center justify-center text-text-dim">Chargement…</div>}>
      <AutresUView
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

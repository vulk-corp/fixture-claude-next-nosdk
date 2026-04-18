import { getAllCaData, getSecteursList, getSecteurFamillesMap } from "@/lib/data/ca-repository";
import { computeCombinedTendances } from "@/lib/data/tendancesCalculations";
import { getLatestWeek } from "@/lib/data/calculations";
import { DEFAULT_SEUILS } from "@/lib/data/types";
import { requireRole } from "@/lib/auth/require-role";
import ParametresClient from "@/components/parametres/ParametresClient";

export default async function ParametresPage() {
  await requireRole(["admin", "directeur"]);
  // Données statiques de référence (petites tables, pas besoin de rawData complet)
  const [secteurs, secteurFamilles, rawData] = await Promise.all([
    getSecteursList(),
    getSecteurFamillesMap(),
    getAllCaData(),
  ]);

  const latestWeek     = getLatestWeek(rawData);
  const initialPreview = computeCombinedTendances(rawData, latestWeek, DEFAULT_SEUILS);

  return (
    <ParametresClient
      secteurs={secteurs}
      secteurFamilles={secteurFamilles}
      latestWeek={latestWeek}
      initialPreview={initialPreview}
    />
  );
}

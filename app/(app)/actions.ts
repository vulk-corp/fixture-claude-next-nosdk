'use server';

import { getAllCaData } from '@/lib/data/ca-repository';
import { computeCombinedTendances } from '@/lib/data/tendancesCalculations';
import { computeAutresCombined }    from '@/lib/data/tendancesCalculations';
import type { SeuilsConfig, TendancesData, AutresUData } from '@/lib/data/types';

/**
 * Recompute les tendances Sageau avec les seuils passés depuis le client
 * (localStorage). Utilisé par TendancesView et ParametresClient.
 */
export async function recomputeTendancesAction(
  week: number,
  seuils: SeuilsConfig,
): Promise<TendancesData> {
  const rawData = await getAllCaData();
  return computeCombinedTendances(rawData, week, seuils);
}

/**
 * Recompute les tendances Autres U avec les seuils passés depuis le client.
 * Utilisé par AutresUView.
 */
export async function recomputeAutresUAction(
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig,
): Promise<AutresUData> {
  const rawData = await getAllCaData();
  return computeAutresCombined(rawData, week, magasinsExternes, seuils);
}

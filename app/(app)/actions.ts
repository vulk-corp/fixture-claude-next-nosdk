'use server';

import { getAllCaData } from '@/lib/data/ca-repository';
import { computeCombinedTendances } from '@/lib/data/tendancesCalculations';
import { computeAutresCombined }    from '@/lib/data/tendancesCalculations';
import type { SeuilsConfig, TendancesData, AutresUData } from '@/lib/data/types';
import { assertRole } from '@/lib/auth/assert-role';

/**
 * Recompute les tendances Sageau avec les seuils passés depuis le client
 * (localStorage). Utilisé par TendancesView et ParametresClient.
 *
 * Réservée aux admins et directeurs (l'uploader n'a pas accès aux tendances).
 */
export async function recomputeTendancesAction(
  week: number,
  seuils: SeuilsConfig,
): Promise<TendancesData> {
  const auth = await assertRole(['admin', 'directeur']);
  if (!auth.ok) throw new Error(auth.error);
  const rawData = await getAllCaData();
  return computeCombinedTendances(rawData, week, seuils);
}

/**
 * Recompute les tendances Autres U avec les seuils passés depuis le client.
 * Utilisé par AutresUView. Réservée aux admins et directeurs.
 */
export async function recomputeAutresUAction(
  week: number,
  magasinsExternes: string[],
  seuils: SeuilsConfig,
): Promise<AutresUData> {
  const auth = await assertRole(['admin', 'directeur']);
  if (!auth.ok) throw new Error(auth.error);
  const rawData = await getAllCaData();
  return computeAutresCombined(rawData, week, magasinsExternes, seuils);
}

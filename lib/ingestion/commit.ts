// ─── Commit d'un upload validé ───────────────────────────────────────────────
//
// Wrapper fin au-dessus de la fonction SQL commit_ca_upload(),
// qui fait tout le travail atomiquement côté Postgres :
//   - auto-création des filières/secteurs/familles manquantes
//   - DELETE ciblé des anciennes données (annee, semaine, magasins)
//   - INSERT des nouvelles rows dans ca_data
//   - INSERT d'une ligne d'audit dans ca_uploads
//
// Le wrapper TS ne fait que :
//   1. Résoudre les noms UPERF → noms officiels via le ValidationReport
//   2. Transformer parsed.rows en payload jsonb attendu par la fonction SQL
//   3. Appeler supabase.rpc('commit_ca_upload', …)
//   4. Retourner le CommitResult typé
//
// Pré-conditions :
//   - report.canCommit === true (tous les magasins sont reconnus)
//   - supabase client avec service_role côté serveur (bypass RLS pour ca_data)
// ─────────────────────────────────────────────────────────────────────────────

import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CommitInput,
  CommitResult,
  ParsedFile,
  ValidationReport,
} from './types';

/**
 * Commit atomique d'un upload validé.
 *
 * @throws Error si report.canCommit est false ou si la fonction SQL échoue.
 */
export async function commitValidatedFile(
  parsed: ParsedFile,
  report: ValidationReport,
  supabase: SupabaseClient,
  input: CommitInput,
): Promise<CommitResult> {
  if (!report.canCommit) {
    throw new Error(
      `Commit impossible : ${report.magasins.unknown.length} magasin(s) UPERF non mappé(s). ` +
      `Les magasins "${report.magasins.unknown.map((u) => u.nom_uperf).join('", "')}" ` +
      `doivent être mappés sur une fiche magasin (nom_uperf) avant import.`,
    );
  }

  // ─── Résolution nom_uperf → nom_officiel ───────────────────────────────
  const uperfToOfficiel = new Map<string, string>();
  for (const m of report.magasins.recognized) {
    uperfToOfficiel.set(m.nom_uperf, m.nom_officiel);
  }

  // ─── Construction du payload JSON pour la fonction SQL ─────────────────
  const rowsPayload = parsed.rows
    .map((r) => {
      const nomOfficiel = uperfToOfficiel.get(r.magasin_uperf);
      if (!nomOfficiel) {
        // Ne devrait pas arriver puisque canCommit === true, mais safeguard
        return null;
      }
      return {
        magasin_nom: nomOfficiel,
        filiere: r.filiere,
        secteur: r.secteur,
        famille: r.famille_caisse,
        ca: r.ca,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  if (rowsPayload.length !== parsed.rows.length) {
    throw new Error(
      `Incohérence interne : ${parsed.rows.length - rowsPayload.length} row(s) sans mapping magasin ` +
      `malgré canCommit=true. Arrêt par sécurité.`,
    );
  }

  // ─── Appel RPC atomique ────────────────────────────────────────────────
  const { data, error } = await supabase.rpc('commit_ca_upload', {
    p_annee: input.annee,
    p_semaine: input.semaine,
    p_user_id: input.userId,
    p_fichier: input.fichier,
    p_rows: rowsPayload,
  });

  if (error) {
    throw new Error(`Commit SQL a échoué : ${error.message}`);
  }

  if (!data || typeof data !== 'object') {
    throw new Error(`Commit SQL : réponse invalide reçue (${JSON.stringify(data)})`);
  }

  return data as CommitResult;
}

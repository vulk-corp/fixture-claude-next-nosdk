// ─────────────────────────────────────────────────────────────────────────────
// Fraîcheur des données CA
//
// Calcule l'état "à jour / en retard / vide" en comparant la dernière semaine
// importée avec succès (table ca_uploads) à la semaine ISO attendue
// (= semaine courante - 1 : on importe toujours la semaine écoulée).
//
// Consommé par <DataFreshnessBadge /> dans les pages Dashboard, Tendances,
// Autres U et Suivi. Utilise le client admin (service_role) pour pouvoir être
// appelé par un directeur (la policy RLS sur ca_uploads ne laisse lire que
// les admins et uploaders).
// ─────────────────────────────────────────────────────────────────────────────

import { createClient } from "@supabase/supabase-js";

// Note : on n'utilise pas le type `Database` ici parce que `ca_uploads`
// n'est pas encore modélisé dedans (ajouté par la migration 004, pas encore
// reflété dans lib/types/database.ts). Même pattern que les autres consumers
// de ca_uploads (administration/imports/page.tsx, ingestion/commit.ts).
function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

export type FreshnessState =
  | {
      kind: "ok";
      lastAnnee: number;
      lastSemaine: number;
      lastAuthor: string | null;
      lastImportedAt: string;
    }
  | {
      kind: "stale";
      lastAnnee: number;
      lastSemaine: number;
      expectedAnnee: number;
      expectedSemaine: number;
      lastAuthor: string | null;
      lastImportedAt: string;
    }
  | { kind: "empty"; expectedAnnee: number; expectedSemaine: number };

/**
 * Semaine ISO 8601 précédant aujourd'hui.
 * C'est la semaine qu'on devrait avoir en base pour piloter le CA actuel.
 * (Même algo que app/(app)/administration/imports/page.tsx, gardé local pour
 * éviter une dépendance croisée entre modules.)
 */
export function getExpectedWeek(now: Date = new Date()): { annee: number; semaine: number } {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7; // 1..7 (lun=1 .. dim=7)
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // jeudi de la semaine courante
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekCurrent = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  if (weekCurrent > 1) return { annee: d.getUTCFullYear(), semaine: weekCurrent - 1 };

  // Cas de bord : début janvier → la semaine précédente est en décembre N-1.
  const prevYear = d.getUTCFullYear() - 1;
  const lastDayPrev = new Date(Date.UTC(prevYear, 11, 31));
  const lastDayNum = lastDayPrev.getUTCDay() || 7;
  const lastThursday = new Date(lastDayPrev);
  lastThursday.setUTCDate(lastThursday.getUTCDate() + 4 - lastDayNum);
  const prevYearStart = new Date(Date.UTC(prevYear, 0, 1));
  const weeksInPrevYear = Math.ceil(
    ((lastThursday.getTime() - prevYearStart.getTime()) / 86400000 + 1) / 7,
  );
  return { annee: prevYear, semaine: weeksInPrevYear };
}

/**
 * Lit le dernier import réussi (`statut = 'ok'`) et en déduit l'état de fraîcheur.
 * Retourne `empty` s'il n'y a jamais eu d'import réussi.
 */
export async function getFreshnessState(): Promise<FreshnessState> {
  const admin = adminClient();
  const expected = getExpectedWeek();

  // On trie par (annee, semaine) décroissant pour avoir la semaine la plus
  // récente importée, quelle que soit la date de création de la ligne.
  const { data: last } = await admin
    .from("ca_uploads")
    .select("annee, semaine, created_at, user_id")
    .eq("statut", "ok")
    .order("annee", { ascending: false })
    .order("semaine", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!last) {
    return {
      kind: "empty",
      expectedAnnee: expected.annee,
      expectedSemaine: expected.semaine,
    };
  }

  let author: string | null = null;
  if (last.user_id) {
    const { data: profile } = await admin
      .from("profiles")
      .select("nom, prenom")
      .eq("id", last.user_id)
      .maybeSingle();
    if (profile) {
      author = [profile.prenom, profile.nom].filter(Boolean).join(" ") || null;
    }
  }

  // Clé numérique simple pour comparer lexicographiquement (annee, semaine).
  const lastKey = last.annee * 100 + last.semaine;
  const expectedKey = expected.annee * 100 + expected.semaine;

  if (lastKey >= expectedKey) {
    return {
      kind: "ok",
      lastAnnee: last.annee,
      lastSemaine: last.semaine,
      lastAuthor: author,
      lastImportedAt: last.created_at,
    };
  }

  return {
    kind: "stale",
    lastAnnee: last.annee,
    lastSemaine: last.semaine,
    expectedAnnee: expected.annee,
    expectedSemaine: expected.semaine,
    lastAuthor: author,
    lastImportedAt: last.created_at,
  };
}

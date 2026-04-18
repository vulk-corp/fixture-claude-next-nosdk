"use server";

// Server Actions "administration des magasins".
// Pour l'instant, seul nom_uperf est persisté en BDD via ce fichier :
// le reste de la fiche magasin est encore un mock côté client (cf.
// lib/data/magasins-mock.ts). Cf. DEPLOIEMENT.md priorité moyenne #5.

import { createClient } from "@supabase/supabase-js";
import { assertRole } from "@/lib/auth/assert-role";

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

/**
 * Met à jour le champ nom_uperf (clé de matching UPERF) d'un magasin,
 * identifié par son nom officiel (la table magasins a un index unique
 * sur `nom` qui rend ce lookup safe).
 *
 * Sécurité : admin uniquement.
 *
 * @param nomOfficiel  Nom du magasin dans la table magasins (ex. "Vaucresson")
 * @param nomUperf     Nouveau nom UPERF ou null pour effacer le mapping
 */
export async function updateMagasinNomUperf(
  nomOfficiel: string,
  nomUperf: string | null,
): Promise<{ error?: string }> {
  const auth = await assertRole(["admin"]);
  if (!auth.ok) return { error: auth.error };

  const nomClean = nomOfficiel.trim();
  if (!nomClean) return { error: "Nom de magasin manquant" };

  // Normaliser le nom UPERF : trim + null si vide
  const valueClean = nomUperf && nomUperf.trim().length > 0 ? nomUperf.trim() : null;

  const admin = createAdminClient();
  const { error } = await admin
    .from("magasins")
    .update({ nom_uperf: valueClean })
    .eq("nom", nomClean);

  if (error) {
    // Erreur typique : contrainte unique si le nom_uperf est déjà utilisé par un autre magasin
    if (error.code === "23505") {
      return {
        error: `Ce nom UPERF est déjà utilisé par un autre magasin. Chaque nom_uperf doit être unique.`,
      };
    }
    return { error: error.message };
  }

  return {};
}

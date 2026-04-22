// Helper partagé pour récupérer le scope magasins d'un utilisateur.
//
// Règles :
// - admin → retourne `null` = pas de scope (voit tout le groupement).
// - directeur / uploader → retourne la liste de magasins affectés via user_magasins.
//   Peut être vide (directeur sans affectation) : dans ce cas { uperfNames: [], humanNames: [], magasinIds: [] }.
//
// ⚠️ Règle métier importante (cf. mémoire "Mismatch clé magasin UPerf vs humaine") :
//   - `uperfNames` matche `ca_data.magasin` (UPPERCASE, source UPerf)
//   - `humanNames` matche `suivi.magasin` (nom humain, ex: "Super U Vaucresson")
//   - Les deux sont dérivés de `magasins.nom_uperf` / `magasins.nom`.
//
// Utilise le client admin pour bypasser les RLS sur `user_magasins` (un directeur ne voit
// par défaut que ses propres affectations via policy `user_magasins_read_own`, ce qui suffit,
// mais on reste sur admin client pour homogénéité avec require-role et pour éviter les
// surprises de contexte côté Server Component).

import { createClient as createAdminClient } from "@supabase/supabase-js";
import type { Role } from "@/lib/types/database";

export interface UserMagasinScope {
  /** Noms UPerf (UPPERCASE) — à comparer contre `ca_data.magasin` */
  uperfNames: string[];
  /** Noms humains — à comparer contre `suivi.magasin` et pour l'affichage */
  humanNames: string[];
  /** IDs magasins — pour les joins SQL */
  magasinIds: string[];
}

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

/**
 * Retourne le scope magasins pour un user donné.
 *
 * @returns `null` si admin (pas de scope = voit tout).
 *          `UserMagasinScope` sinon (peut être vide).
 */
export async function getUserMagasinsScope(
  userId: string,
  role: Role,
): Promise<UserMagasinScope | null> {
  if (role === "admin") return null;

  // Toute la logique est wrappée en try/catch pour garantir qu'un pépin sur
  // user_magasins (RLS, réseau, env manquant) n'abatte jamais un Server Component
  // appelant. Fallback = scope vide (le user verra 0 partout mais sans crash).
  try {
    const admin = getAdminClient();

    const { data, error } = await admin
      .from("user_magasins")
      .select("magasin_id, magasins!inner(id, nom, nom_uperf)")
      .eq("user_id", userId);

    if (error || !data) {
      console.warn("[scope] getUserMagasinsScope query error:", error);
      return { uperfNames: [], humanNames: [], magasinIds: [] };
    }

    // Cast via unknown : le client Supabase type `magasins` en tableau même avec !inner
    // car la relation n'est pas déclarée 1-1 dans le schéma. En pratique c'est bien un objet.
    const rows = data as unknown as Array<{
      magasin_id: string;
      magasins: { id: string; nom: string; nom_uperf: string | null } | null;
    }>;

    const uperfNames: string[] = [];
    const humanNames: string[] = [];
    const magasinIds: string[] = [];

    for (const row of rows) {
      const m = row.magasins;
      if (!m) continue;
      magasinIds.push(m.id);
      humanNames.push(m.nom);
      // nom_uperf absent → fallback sur nom UPPER (cas hors Sageau couvert par migration 008)
      uperfNames.push(m.nom_uperf ?? m.nom.toUpperCase());
    }

    return { uperfNames, humanNames, magasinIds };
  } catch (e) {
    console.error("[scope] getUserMagasinsScope threw:", e);
    return { uperfNames: [], humanNames: [], magasinIds: [] };
  }
}

/** Helper UI : "mes X magasins" / "mon magasin" / "aucun magasin rattaché" */
export function formatScopeLabel(scope: UserMagasinScope | null): string {
  if (scope === null) return "sur le groupement";
  const n = scope.humanNames.length;
  if (n === 0) return "aucun magasin rattaché";
  if (n === 1) return "sur mon magasin";
  return `sur mes ${n} magasins`;
}

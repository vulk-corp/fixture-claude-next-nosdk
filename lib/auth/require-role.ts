// Garde de route serveur — à appeler tout en haut d'un Server Component.
//
// - Si pas connecté → redirect /login
// - Si compte désactivé → redirect /login
// - Si rôle pas dans `allowedRoles` → redirect vers la home naturelle du rôle
//   (uploader → /administration/imports, autres → /dashboard)
//
// Retourne { user, profile } pour éviter un re-fetch dans la page appelante.
//
// Note perf : le fetch user+profile est dédupliqué via React.cache
// (cf. lib/auth/current-user.ts). Si le layout (app) appelle aussi
// getCurrentUser() dans le même rendu, un seul round-trip Supabase est fait.

import { redirect } from "next/navigation";
import { getCurrentUser, type CurrentUserProfile } from "@/lib/auth/current-user";
import type { Role } from "@/lib/types/database";

// Ré-export pour compat — certaines pages importaient AuthedProfile d'ici.
export type AuthedProfile = CurrentUserProfile;

export async function requireRole(allowedRoles: Role[]) {
  const data = await getCurrentUser();
  if (!data) redirect("/login");

  const { user, profile } = data;

  if (!profile.actif) redirect("/login");

  if (!allowedRoles.includes(profile.role)) {
    // Uploader → sa home est la page d'imports, pas /dashboard
    if (profile.role === "uploader") redirect("/administration/imports");
    redirect("/dashboard");
  }

  return { user, profile };
}

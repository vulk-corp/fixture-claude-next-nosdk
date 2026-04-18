// Garde de route serveur — à appeler tout en haut d'un Server Component.
//
// - Si pas connecté → redirect /login
// - Si compte désactivé → redirect /login
// - Si rôle pas dans `allowedRoles` → redirect vers la home naturelle du rôle
//   (uploader → /administration/imports, autres → /dashboard)
//
// Retourne { user, profile } pour éviter un re-fetch dans la page appelante.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import type { Role } from "@/lib/types/database";

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

export interface AuthedProfile {
  id: string;
  role: Role;
  nom: string | null;
  prenom: string | null;
  actif: boolean;
}

export async function requireRole(allowedRoles: Role[]) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const admin = getAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, role, nom, prenom, actif")
    .eq("id", user.id)
    .single<AuthedProfile>();

  if (!profile || !profile.actif) redirect("/login");

  if (!allowedRoles.includes(profile.role)) {
    // Uploader → sa home est la page d'imports, pas /dashboard
    if (profile.role === "uploader") redirect("/administration/imports");
    redirect("/dashboard");
  }

  return { user, profile };
}

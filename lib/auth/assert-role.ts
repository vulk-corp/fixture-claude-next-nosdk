// Garde de Server Action — variante de requireRole pour les actions.
//
// Différence avec require-role.ts : on NE redirige PAS (les actions ne le
// permettent pas correctement) — on retourne un résultat exploitable par
// l'appelant qui décide de retourner { error: ... } au client.
//
// Usage typique :
//   const auth = await assertRole(["admin"]);
//   if (!auth.ok) return { error: auth.error };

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

export type AssertRoleResult =
  | { ok: true; userId: string; role: Role }
  | { ok: false; error: string };

export async function assertRole(allowedRoles: Role[]): Promise<AssertRoleResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Non authentifié" };

  const admin = getAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("role, actif")
    .eq("id", user.id)
    .single<{ role: Role; actif: boolean }>();

  if (!profile || !profile.actif) return { ok: false, error: "Compte inactif" };
  if (!allowedRoles.includes(profile.role)) return { ok: false, error: "Accès refusé" };

  return { ok: true, userId: user.id, role: profile.role };
}

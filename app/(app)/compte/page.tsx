// Page utilisateur — Mon compte.
//
// Surface minimale pour le moment : infos profil (read-only) + toggle opt-in
// digest hebdomadaire. Sera enrichie plus tard avec changement de mot de
// passe, photo, etc.
//
// Accessible à tous les rôles authentifiés (admin, directeur, uploader).

import { requireRole } from "@/lib/auth/require-role";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import CompteView from "@/components/compte/CompteView";

export default async function ComptePage() {
  const { profile, user } = await requireRole(["admin", "directeur", "uploader"]);

  // On lit email_weekly_digest via service_role pour bypass d'éventuelles RLS
  // restrictives. La page elle-même est filtrée à l'user courant.
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  const { data } = await admin
    .from("profiles")
    .select("email_weekly_digest")
    .eq("id", profile.id)
    .single();

  const optInDefault = data?.email_weekly_digest ?? true;

  return (
    <CompteView
      email={user.email ?? ""}
      prenom={profile.prenom}
      nom={profile.nom}
      role={profile.role}
      initialOptIn={optInDefault}
    />
  );
}

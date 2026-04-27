// Page admin — Notifications email.
//
// Affiche les 3 niveaux de toggle, la whitelist test, le bouton "Envoyer un
// test" et l'historique des derniers envois.
//
// Accès : admin uniquement (requireRole bloque déjà les autres).

import { requireRole } from "@/lib/auth/require-role";
import { getEmailSettings, getTestRecipients, listRecentLogs } from "@/lib/email";
import { getAllCaData } from "@/lib/data/ca-repository";
import { getWeeks2026 } from "@/lib/data/calculations";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import EmailsView from "@/components/admin/EmailsView";

interface UserOption {
  id: string;
  email: string;
  role: "admin" | "directeur";
  prenom: string | null;
  nom: string | null;
}

async function listAdminAndDirecteurUsers(): Promise<UserOption[]> {
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  const { data: profiles } = await admin
    .from("profiles")
    .select("id, role, prenom, nom, actif")
    .in("role", ["admin", "directeur"])
    .eq("actif", true);

  if (!profiles) return [];

  const { data: authData } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const emailMap = new Map<string, string>();
  for (const u of authData?.users ?? []) {
    if (u.email) emailMap.set(u.id, u.email);
  }

  type ProfileRow = { id: string; role: "admin" | "directeur"; prenom: string | null; nom: string | null };
  return (profiles as ProfileRow[])
    .map((p) => ({
      id: p.id,
      email: emailMap.get(p.id) ?? "",
      role: p.role,
      prenom: p.prenom,
      nom: p.nom,
    }))
    .filter((u) => u.email);
}

export default async function EmailsAdminPage() {
  await requireRole(["admin"]);

  const [settings, recipients, logs, rawData, users] = await Promise.all([
    getEmailSettings(),
    getTestRecipients(),
    listRecentLogs(50),
    getAllCaData(),
    listAdminAndDirecteurUsers(),
  ]);

  const weeks = getWeeks2026(rawData);
  const latestWeek = weeks[weeks.length - 1] ?? new Date().getFullYear();

  return (
    <EmailsView
      settings={settings}
      recipients={recipients}
      logs={logs}
      users={users}
      weeks={weeks}
      latestWeek={latestWeek}
    />
  );
}

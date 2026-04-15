import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import Sidebar from "@/components/layout/Sidebar";

export const dynamic = "force-dynamic";

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Utilise le client admin pour bypasser les RLS — sûr car 100% serveur
  const admin = getAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("nom, prenom, role, actif")
    .eq("id", user.id)
    .single();

  // Utilisateur désactivé → retour login
  if (profile?.actif === false) redirect("/login");

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar
        userEmail={user.email ?? ""}
        userNom={profile?.nom ?? null}
        userPrenom={profile?.prenom ?? null}
        userRole={profile?.role ?? "directeur"}
      />
      <main className="flex-1 overflow-y-auto">
        <div className="p-6 max-w-screen-xl mx-auto">{children}</div>
      </main>
    </div>
  );
}

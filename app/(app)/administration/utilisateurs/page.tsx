import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { Users, Send, UserMinus } from "lucide-react";
import UsersClient from "@/components/users/UsersClient";
import HelpButton from "@/components/help/HelpButton";
import PageGuide from "@/components/help/PageGuide";
import { ADMIN_USERS_KPIS, ADMIN_USERS_GUIDE } from "@/lib/help/admin-utilisateurs";

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}

export default async function GererUtilisateursPage() {
  const supabase = await createClient();

  // Vérifier que l'utilisateur est connecté
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Utilise le client admin pour bypasser les RLS — sûr car 100% serveur
  const admin = getAdminClient();

  // Vérifier que l'utilisateur est admin — sinon rediriger
  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") redirect("/dashboard");

  // Récupérer les utilisateurs avec leurs magasins
  const { data: users } = await admin
    .from("v_users_magasins")
    .select("*")
    .order("created_at", { ascending: false });

  // Récupérer la liste des magasins disponibles
  const { data: magasins } = await admin
    .from("magasins")
    .select("id, nom")
    .eq("actif", true)
    .order("nom");

  // ─── KPI ─────────────────────────────────────────────────────
  const allUsers = users ?? [];
  const nbActifs   = allUsers.filter((u) => u.actif && u.last_sign_in_at).length;
  const nbAttente  = allUsers.filter((u) => u.actif && !u.last_sign_in_at && u.invited_at).length;
  const nbInactifs = allUsers.filter((u) => !u.actif).length;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Gestion des utilisateurs
        </h1>
        <PageGuide guide={ADMIN_USERS_GUIDE} />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-3.5 mb-5">

        {/* Actifs */}
        <div className="bg-surface border border-border rounded-xl px-6 py-5 relative overflow-hidden">
          <div className="absolute left-0 inset-y-0 w-1 rounded-l-xl bg-success" />
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-[11px] font-semibold text-text-muted uppercase tracking-[0.07em] inline-flex items-center">
              Utilisateurs actifs
              <HelpButton def={ADMIN_USERS_KPIS.utilisateursActifs} />
            </span>
          </div>
          <div className="flex items-end justify-between">
            <span className="text-5xl font-bold tracking-tight text-success leading-none">
              {nbActifs}
            </span>
            <div className="w-9 h-9 rounded-[10px] bg-success/10 flex items-center justify-center mb-1">
              <Users className="w-[18px] h-[18px] text-success" />
            </div>
          </div>
        </div>

        {/* Invitations en attente */}
        <div className="bg-surface border border-border rounded-xl px-6 py-5 relative overflow-hidden">
          <div className="absolute left-0 inset-y-0 w-1 rounded-l-xl bg-warning" />
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-[11px] font-semibold text-text-muted uppercase tracking-[0.07em] inline-flex items-center">
              Invitations en attente
              <HelpButton def={ADMIN_USERS_KPIS.invitationsEnAttente} />
            </span>
          </div>
          <div className="flex items-end justify-between">
            <span className="text-5xl font-bold tracking-tight text-warning leading-none">
              {nbAttente}
            </span>
            <div className="w-9 h-9 rounded-[10px] bg-warning/10 flex items-center justify-center mb-1">
              <Send className="w-[18px] h-[18px] text-warning" />
            </div>
          </div>
        </div>

        {/* Inactifs */}
        <div className="bg-surface border border-border rounded-xl px-6 py-5 relative overflow-hidden">
          <div className="absolute left-0 inset-y-0 w-1 rounded-l-xl bg-border" />
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-[11px] font-semibold text-text-muted uppercase tracking-[0.07em] inline-flex items-center">
              Utilisateurs inactifs
              <HelpButton def={ADMIN_USERS_KPIS.utilisateursInactifs} />
            </span>
          </div>
          <div className="flex items-end justify-between">
            <span className="text-5xl font-bold tracking-tight text-text-dim leading-none">
              {nbInactifs}
            </span>
            <div className="w-9 h-9 rounded-[10px] bg-border/50 flex items-center justify-center mb-1">
              <UserMinus className="w-[18px] h-[18px] text-text-muted" />
            </div>
          </div>
        </div>

      </div>

      <UsersClient
        initialUsers={allUsers}
        magasins={magasins ?? []}
      />
    </div>
  );
}

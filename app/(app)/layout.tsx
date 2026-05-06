import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import Sidebar from "@/components/layout/Sidebar";
import { PostHogIdentify } from "@/components/posthog-identify";

// Note : pas de `force-dynamic` — le layout est déjà dynamique de facto parce
// qu'il lit les cookies (via Supabase). Retirer `force-dynamic` permet à Next.js
// d'appliquer sa stratégie de "partial rendering" : sur une navigation vers une
// page enfant, le layout n'est pas forcément ré-exécuté si ses dépendances n'ont
// pas changé. Combiné à React.cache sur getCurrentUser, ça supprime 1 à 2
// round-trips Supabase par navigation.

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const data = await getCurrentUser();
  if (!data) redirect("/login");

  const { user, profile } = data;
  // Utilisateur désactivé → retour login
  if (!profile.actif) redirect("/login");

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Identifie le user dans PostHog côté client une fois qu'on a son
          profil côté serveur. Pas de gating : si PostHog n'est pas init
          (clé absente, ad-blocker), le composant no-op. */}
      <PostHogIdentify
        userId={user.id}
        email={user.email ?? null}
        role={profile.role}
        prenom={profile.prenom}
        nom={profile.nom}
      />
      <Sidebar
        userEmail={user.email ?? ""}
        userNom={profile.nom}
        userPrenom={profile.prenom}
        userRole={profile.role}
      />
      <main className="flex-1 overflow-y-auto">
        <div className="p-6 max-w-screen-xl mx-auto">{children}</div>
      </main>
    </div>
  );
}

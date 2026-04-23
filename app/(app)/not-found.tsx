import Link from "next/link";
import { Home } from "lucide-react";

// 404 du segment authentifié — déclenché par notFound() dans une page (app).
// Le layout (app)/layout.tsx (Sidebar + check auth) reste monté, donc on
// n'a qu'à fournir le contenu central. Pas besoin du logo ni du lien /login,
// l'utilisateur est connecté à ce stade.
export default function AppNotFound() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-full max-w-md text-center">
        <div className="bg-surface rounded-xl border border-border p-8 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-label text-text-muted mb-2">
            Erreur 404
          </p>
          <h1 className="text-xl font-semibold text-text-primary mb-2">
            Page introuvable
          </h1>
          <p className="text-sm text-text-muted mb-6">
            La page que vous cherchez n'existe pas ou a été déplacée.
          </p>

          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 py-2 px-4 text-sm font-medium text-white rounded-lg transition-opacity hover:opacity-90"
            style={{ backgroundColor: "#0CBDB5" }}
          >
            <Home className="w-4 h-4" />
            Retour au tableau de bord
          </Link>
        </div>
      </div>
    </div>
  );
}

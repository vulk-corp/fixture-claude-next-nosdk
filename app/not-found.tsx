import Link from "next/link";
import { Home, LogIn } from "lucide-react";

// 404 globale — affichée pour les routes hors segment (app) authentifié.
// Mise en page autonome (sans Sidebar) car on ne sait pas si l'utilisateur
// est connecté à ce niveau-là. On propose donc deux portes de sortie :
//   - /dashboard (utile si déjà loggué — le middleware redirige sinon)
//   - /login (porte d'entrée par défaut)
export default function NotFound() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md text-center">
        {/* Logo */}
        <div className="flex justify-center mb-6">
          <div
            className="inline-flex items-center justify-center w-12 h-12 rounded-xl"
            style={{ backgroundColor: "#0CBDB5" }}
          >
            <span className="text-white font-bold text-lg">Z</span>
          </div>
        </div>

        {/* Card */}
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

          <div className="flex flex-col sm:flex-row gap-2">
            <Link
              href="/dashboard"
              className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 text-sm font-medium text-white rounded-lg transition-opacity hover:opacity-90"
              style={{ backgroundColor: "#0CBDB5" }}
            >
              <Home className="w-4 h-4" />
              Retour au tableau de bord
            </Link>
            <Link
              href="/login"
              className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 text-sm font-medium text-text-primary bg-surface border border-border rounded-lg hover:bg-background transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Se connecter
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

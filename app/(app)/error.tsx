"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCw, Home } from "lucide-react";

// Error boundary du segment authentifié (app).
// Capture les erreurs runtime des Server/Client Components enfants ET des
// Server Actions (actions/* renvoyées via React). Le layout (Sidebar) reste
// monté autour, donc on n'a PAS à reproduire le chrome ici.
//
// Doit être un Client Component (directive "use client") — exigence Next.js.
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log côté client — utile pour debug en preprod via la console navigateur.
    // Le digest sert à corréler avec les logs serveur Vercel.
    console.error("[AppError]", error);
  }, [error]);

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-full max-w-md text-center">
        <div className="bg-surface rounded-xl border border-border p-8 shadow-sm">
          <div className="flex justify-center mb-4">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-danger-light">
              <AlertTriangle className="w-6 h-6 text-danger" />
            </div>
          </div>

          <p className="text-xs font-medium uppercase tracking-label text-text-muted mb-2">
            Erreur inattendue
          </p>
          <h1 className="text-xl font-semibold text-text-primary mb-2">
            Quelque chose s'est mal passé
          </h1>
          <p className="text-sm text-text-muted mb-6">
            Une erreur est survenue lors du chargement de cette page. Vous
            pouvez réessayer ou revenir au tableau de bord.
          </p>

          {error.digest && (
            <p className="text-xs text-text-dim mb-6 font-mono">
              ref&nbsp;: {error.digest}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              onClick={reset}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 text-sm font-medium text-white rounded-lg transition-opacity hover:opacity-90"
              style={{ backgroundColor: "#0CBDB5" }}
            >
              <RotateCw className="w-4 h-4" />
              Réessayer
            </button>
            <Link
              href="/dashboard"
              className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 text-sm font-medium text-text-primary bg-surface border border-border rounded-lg hover:bg-background transition-colors"
            >
              <Home className="w-4 h-4" />
              Tableau de bord
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

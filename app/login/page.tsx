"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supabase = createClient();

<<<<<<< Updated upstream
=======
  // Détecte les flux d'auth qui arrivent avec un token dans le hash :
  //   - invite    : première connexion après invitation → set-password
  //   - recovery  : reset mot de passe → set-password
  //   - signup    : confirmation d'email → dashboard
  //   - magiclink : connexion sans mot de passe → dashboard
  // Supabase envoie ces tokens dans le hash (#access_token=...&type=X),
  // invisible côté serveur, donc on les gère ici côté client.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.includes("access_token")) return;

    const params = new URLSearchParams(hash.slice(1));
    const type = params.get("type");

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      if (type === "invite" || type === "recovery") {
        window.location.href = "/set-password";
      } else {
        window.location.href = "/dashboard";
      }
    });
  }, []);

>>>>>>> Stashed changes
  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError("Email ou mot de passe incorrect.");
      setLoading(false);
      return;
    }

    // Redirection gérée par le middleware
    window.location.href = "/dashboard";
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo / Titre */}
        <div className="text-center mb-8">
          <div
            className="inline-flex items-center justify-center w-12 h-12 rounded-xl mb-4"
            style={{ backgroundColor: "#0CBDB5" }}
          >
            <span className="text-white font-bold text-lg">U</span>
          </div>
          <h1 className="text-xl font-semibold text-text-primary">
            Super U Pilotage
          </h1>
          <p className="text-sm text-text-muted mt-1">Sageau SA</p>
        </div>

        {/* Formulaire */}
        <div className="bg-surface rounded-xl border border-border p-6 shadow-sm">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-text-primary mb-1.5"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background
                           focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent
                           placeholder:text-text-dim"
                placeholder="votre@email.com"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-text-primary mb-1.5"
              >
                Mot de passe
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-background
                           focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent"
              />
            </div>

            {error && (
              <div className="text-sm text-danger bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 px-4 text-sm font-medium text-white rounded-lg
                         transition-opacity disabled:opacity-60"
              style={{ backgroundColor: "#0CBDB5" }}
            >
              {loading ? "Connexion…" : "Se connecter"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const supabase = createClient();

  // Gère les tokens d'auth dans le hash (#access_token=...&type=X) :
  //   - recovery : reset mot de passe → set-password
  //   - invite   : première connexion → set-password
  //
  // Pourquoi parser le hash à la main au lieu de laisser detectSessionInUrl
  // de Supabase le faire : @supabase/ssr (createBrowserClient) tourne en
  // flow PKCE par défaut et n'auto-consomme PAS les tokens hash-based
  // (flow implicit) que Supabase utilise pour les emails invite/recovery.
  // Sans ce handler, le hash reste dans l'URL, aucune session n'est créée,
  // et l'utilisateur reste bloqué sur /login.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || hash.length < 2) return;

    const params = new URLSearchParams(hash.slice(1));
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const type = params.get("type");

    if (!accessToken || !refreshToken) return;
    if (type !== "recovery" && type !== "invite") return;

    // Établit la session côté client (écrit les cookies via @supabase/ssr),
    // puis redirige vers /set-password une fois la session persistée.
    supabase.auth
      .setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => {
        if (error) {
          setError("Lien invalide ou expiré. Merci de redemander une invitation.");
          return;
        }
        // Nettoie le hash et redirige — à ce stade les cookies sont posés
        window.location.replace("/set-password");
      });
  }, []);

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/set-password`,
    });

    setLoading(false);
    if (error) {
      setError("Une erreur est survenue. Vérifiez l'adresse email.");
      return;
    }
    setResetSent(true);
  }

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
            <span className="text-white font-bold text-lg">Z</span>
          </div>
          <h1 className="text-xl font-semibold text-text-primary">
            Zyouane
          </h1>
          <p className="text-sm text-text-muted mt-1">Pilotage du chiffre d'affaires</p>
        </div>

        {/* Formulaire */}
        <div className="bg-surface rounded-xl border border-border p-6 shadow-sm">
          {resetSent ? (
            <div className="text-center py-2">
              <p className="text-sm text-text-primary font-medium">Email envoyé !</p>
              <p className="text-sm text-text-muted mt-1">
                Vérifiez votre boîte mail et cliquez sur le lien pour réinitialiser votre mot de passe.
              </p>
              <button
                onClick={() => { setResetMode(false); setResetSent(false); }}
                className="mt-4 text-sm font-medium"
                style={{ color: "#0CBDB5" }}
              >
                Retour à la connexion
              </button>
            </div>
          ) : resetMode ? (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-text-primary mb-1.5"
                >
                  Votre adresse email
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
                {loading ? "Envoi…" : "Envoyer le lien de réinitialisation"}
              </button>

              <button
                type="button"
                onClick={() => { setResetMode(false); setError(null); }}
                className="w-full text-sm text-text-muted hover:text-text-primary transition-colors"
              >
                Retour à la connexion
              </button>
            </form>
          ) : (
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
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="password"
                    className="block text-sm font-medium text-text-primary"
                  >
                    Mot de passe
                  </label>
                  <button
                    type="button"
                    onClick={() => { setResetMode(true); setError(null); }}
                    className="text-xs font-medium"
                    style={{ color: "#0CBDB5" }}
                  >
                    Mot de passe oublié ?
                  </button>
                </div>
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
          )}
        </div>
      </div>
    </div>
  );
}

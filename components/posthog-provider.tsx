"use client";

// PostHog — provider client (init + capture pageviews App Router).
//
// Pourquoi un provider dédié :
//   posthog-js a besoin de window/document → ne peut tourner que côté client.
//   On l'init une fois au mount, dans un useEffect, et on expose le client
//   aux composants enfants via le PHProvider du package posthog-js/react.
//
// Pourquoi capture_pageview: false :
//   Sous App Router, la navigation client (router.push) ne déclenche PAS de
//   `pageview` natif PostHog. On capte manuellement via un composant dédié
//   qui écoute usePathname()/useSearchParams() — c'est le pattern officiel
//   recommandé par PostHog pour Next.js 13+.
//
// Pourquoi /ingest (proxy via next.config.mjs) :
//   - Bypass des ad-blockers (50% des requêtes vers *.posthog.com sont
//     bloquées par défaut sur uBlock/Brave) → meilleure qualité de data.
//   - CSP propre : tout reste en first-party, `connect-src 'self'` suffit.

import { useEffect, Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import posthog from "posthog-js";
import { PostHogProvider as PHProvider, usePostHog } from "posthog-js/react";

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) {
      // Pas de clé configurée → on no-op silencieusement (utile en dev sans .env).
      return;
    }

    posthog.init(key, {
      // Endpoint d'ingestion proxifié via Next.js (cf. next.config.mjs).
      api_host: "/ingest",
      // ui_host = domaine PostHog où s'ouvrent les liens "View in PostHog"
      // (depuis le widget toolbar). N'est pas utilisé pour l'ingestion.
      ui_host:
        process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.posthog.com",

      // App Router : capture manuelle (cf. PostHogPageView ci-dessous).
      capture_pageview: false,
      capture_pageleave: true,

      // Error tracking — capture auto des exceptions JS non catchées
      // + promesses rejetées. Les stack traces sont enrichies via les
      // sourcemaps uploadées au build (à configurer phase 2).
      capture_exceptions: true,

      // Ne crée un "person profile" PostHog que pour les users identifiés
      // (post-login). Évite de polluer le free tier avec des sessions
      // anonymes sur /login qui ne nous apprennent rien.
      person_profiles: "identified_only",

      // Session replay : OFF par défaut côté SDK. Activation + sampling
      // configurés dans le dashboard PostHog (Project settings → Replay).
      // À activer après stabilisation prod, avec sampling 50% pour rester
      // dans le free tier (5k recordings/mois).
      disable_session_recording: false,
      session_recording: {
        // RGPD : masque tous les champs <input> par défaut.
        // À surcharger par classe CSS `ph-no-mask` sur des champs non sensibles.
        maskAllInputs: true,
      },

      loaded: (ph) => {
        if (process.env.NODE_ENV === "development") ph.debug();
      },
    });
  }, []);

  return (
    <PHProvider client={posthog}>
      {/* useSearchParams() doit être wrappé dans <Suspense> sous App Router,
          sinon le build statique échoue avec "useSearchParams() should be
          wrapped in a suspense boundary". */}
      <Suspense fallback={null}>
        <PostHogPageView />
      </Suspense>
      {children}
    </PHProvider>
  );
}

function PostHogPageView() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const ph = usePostHog();

  useEffect(() => {
    if (!ph || !pathname) return;
    let url = window.origin + pathname;
    const qs = searchParams?.toString();
    if (qs) url += `?${qs}`;
    ph.capture("$pageview", { $current_url: url });
  }, [pathname, searchParams, ph]);

  return null;
}

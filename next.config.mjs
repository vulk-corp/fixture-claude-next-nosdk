/** @type {import('next').NextConfig} */

/**
 * Content Security Policy — en mode Report-Only au premier déploiement.
 *
 * Pourquoi Report-Only :
 *   La CSP est l'header le plus susceptible de "casser" l'app si une directive
 *   est trop stricte (Supabase Realtime websocket, hydratation Next.js, etc.).
 *   En Report-Only, le navigateur loggue les violations dans la console mais
 *   n'effectue PAS le blocage. Une fois qu'on a observé qu'aucune ressource
 *   légitime n'est rejetée pendant ~1 semaine, on pourra remplacer
 *   `Content-Security-Policy-Report-Only` par `Content-Security-Policy`
 *   pour activer l'enforcement réel.
 */
// Vercel Live Toolbar (feedback widget injecté automatiquement par Vercel sur
// les déploiements preview + preprod — JAMAIS sur la prod custom domain).
// Pour éviter que la console soit polluée par les violations CSP de ce widget
// pendant les tests preprod, on whitelist explicitement vercel.live + pusher.
// Cf. https://vercel.com/docs/workflow-collaboration/comments/specialized-usage#using-a-content-security-policy
const VERCEL_LIVE = "https://vercel.live";
const VERCEL_PUSHER_WS = "wss://ws-us3.pusher.com";

const cspReportOnly = [
  "default-src 'self'",
  // Next.js : hydratation React + scripts inline générés par le framework
  // + script feedback.js du toolbar Vercel (preview/preprod uniquement)
  `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${VERCEL_LIVE}`,
  // Tailwind + styles inline générés par Next.js
  "style-src 'self' 'unsafe-inline'",
  // Supabase REST + Auth + Realtime (websocket) + websocket Pusher du toolbar Vercel
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co ${VERCEL_LIVE} ${VERCEL_PUSHER_WS}`,
  // Avatars, previews d'upload, images générées
  `img-src 'self' data: blob: https://*.supabase.co ${VERCEL_LIVE}`,
  `font-src 'self' data: ${VERCEL_LIVE}`,
  // iframe du toolbar Vercel Live (preview/preprod uniquement)
  `frame-src 'self' ${VERCEL_LIVE}`,
  // Anti-clickjacking — on n'autorise personne à embarquer le site en iframe
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  // Force HTTPS pendant 2 ans, sous-domaines inclus, eligible au HSTS preload list.
  // ⚠️ Une fois activé, impossible de revenir en HTTP sans attendre l'expiration.
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  // Empêche le navigateur de "deviner" le Content-Type → bloque certains XSS via upload.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Anti-clickjacking côté legacy (frame-ancestors dans la CSP fait la même chose
  // pour les navigateurs modernes, mais X-Frame-Options reste utile pour les vieux UA).
  { key: "X-Frame-Options", value: "DENY" },
  // Limite la fuite d'URL en Referer cross-origin (protège les query strings sensibles).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Désactive l'accès aux APIs sensibles non utilisées par l'app.
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  // CSP en Report-Only — observe sans bloquer (cf. commentaire au-dessus).
  { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
];

const nextConfig = {
  // Tree-shaking agressif sur lucide-react (33 fichiers l'importent).
  // Sans cette option, chaque "use client" qui fait `import { Icon } from "lucide-react"`
  // peut tirer l'ensemble du pack d'icônes (~450 KB) dans le bundle client.
  // Avec optimizePackageImports, Next.js transforme les named imports en sub-path
  // imports au build → seule l'icône importée est incluse.
  // Docs : https://nextjs.org/docs/app/api-reference/next-config-js/optimizePackageImports
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  // PostHog : indispensable pour que les rewrites /ingest/* fonctionnent.
  // Sans ça, Next.js peut rediriger /ingest/decide → /ingest/decide/ (ou
  // l'inverse) et casser les requêtes PostHog (qui n'aiment pas les 308).
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      // PostHog reverse-proxy.
      //
      // Pourquoi : ~50% des requêtes vers *.posthog.com sont bloquées par les
      // ad-blockers (uBlock, Brave Shields, AdGuard). Le reverse proxy fait
      // passer toutes les requêtes pour du first-party → bypass complet et
      // pas de modification CSP nécessaire (tout reste en `self`).
      //
      // Les 3 routes correspondent à la séparation PostHog Cloud EU :
      //   - /ingest/static/* → assets (bundle posthog-js, web workers)
      //   - /ingest/decide   → endpoint feature flags / config
      //   - /ingest/*        → ingestion events + capture batch
      //
      // Docs : https://posthog.com/docs/advanced/proxy/nextjs
      {
        source: "/ingest/static/:path*",
        destination: "https://eu-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/ingest/decide",
        destination: "https://eu.i.posthog.com/decide",
      },
      {
        source: "/ingest/:path*",
        destination: "https://eu.i.posthog.com/:path*",
      },
    ];
  },
  async headers() {
    return [
      {
        // S'applique à toutes les routes (pages + API + assets statiques).
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;

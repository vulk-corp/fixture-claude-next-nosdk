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
const cspReportOnly = [
  "default-src 'self'",
  // Next.js : hydratation React + scripts inline générés par le framework
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  // Tailwind + styles inline générés par Next.js
  "style-src 'self' 'unsafe-inline'",
  // Supabase REST + Auth + Realtime (websocket)
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  // Avatars, previews d'upload, images générées
  "img-src 'self' data: blob: https://*.supabase.co",
  "font-src 'self' data:",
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

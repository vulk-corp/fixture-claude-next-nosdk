// Briques HTML communes aux templates email.
//
// Pourquoi des chaînes HTML inline et pas React Email ?
//   - Pas de dépendance à @react-email/render (~600 Ko de surface).
//   - Tous les clients email (Gmail, Outlook 2016+, Apple Mail) supportent
//     les tableaux + inline styles parfaitement.
//   - Le code reste lisible et facile à itérer visuellement.
//
// Convention : toutes les couleurs en hexa (CSS vars KO en email),
// largeur max 600px (mobile-friendly), inline styles partout.

const BRAND       = "#0CBDB5";
const TEXT_PRIM   = "#0F1A1B";
const TEXT_MUTED  = "#5A6B6E";
const TEXT_DIM    = "#8A989B";
const BG          = "#F5F7F8";
const SURFACE     = "#FFFFFF";
const BORDER      = "#E4EBED";
const DANGER      = "#E0394A";
const SUCCESS     = "#0FA672";
const WARNING     = "#E89712";

export const EMAIL_COLORS = {
  BRAND, TEXT_PRIM, TEXT_MUTED, TEXT_DIM, BG, SURFACE, BORDER,
  DANGER, SUCCESS, WARNING,
};

/** Wrapper HTML complet avec doctype + meta. Tous les templates passent par là. */
export function emailShell(opts: {
  preheader: string;       // Texte d'aperçu masqué (ce que les clients affichent à côté du subject)
  bodyHtml: string;
  unsubscribeUrl: string;
}): string {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>Zyouane</title>
</head>
<body style="margin:0;padding:0;background:${BG};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:${TEXT_PRIM};-webkit-font-smoothing:antialiased;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escape(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};padding:24px 12px;">
  <tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${SURFACE};border-radius:12px;border:1px solid ${BORDER};overflow:hidden;">
      <tr><td style="padding:24px 28px 8px;">
        <div style="font-size:13px;font-weight:700;color:${BRAND};letter-spacing:0.5px;">ZYOUANE</div>
      </td></tr>
      ${opts.bodyHtml}
    </table>
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;margin-top:16px;">
      <tr><td style="padding:0 12px;text-align:center;font-size:11px;color:${TEXT_DIM};line-height:1.5;">
        Tu reçois cet email car tu es utilisateur de Zyouane.<br>
        <a href="${opts.unsubscribeUrl}" style="color:${TEXT_DIM};text-decoration:underline;">Me désabonner du récap hebdomadaire</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

/** Section avec titre + contenu */
export function section(opts: { title: string; subtitle?: string; bodyHtml: string }): string {
  return `<tr><td style="padding:20px 28px 8px;">
  <div style="font-size:11px;font-weight:700;color:${TEXT_DIM};letter-spacing:0.6px;text-transform:uppercase;">${escape(opts.title)}</div>
  ${opts.subtitle ? `<div style="font-size:13px;color:${TEXT_MUTED};margin-top:4px;">${escape(opts.subtitle)}</div>` : ""}
</td></tr>
<tr><td style="padding:8px 28px 16px;">${opts.bodyHtml}</td></tr>`;
}

/** Bandeau metric (CA + evolution) */
export function metricBanner(opts: {
  label: string;
  valueMain: string;
  valueSub?: string;
  evol: number; // pourcentage en valeur décimale (ex: 0.034 = +3.4%)
  evolEur?: number;
}): string {
  const isPos = opts.evol >= 0;
  const color = isPos ? SUCCESS : DANGER;
  const arrow = isPos ? "▲" : "▼";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};border-radius:10px;">
  <tr><td style="padding:16px 18px;">
    <div style="font-size:11px;color:${TEXT_DIM};font-weight:600;letter-spacing:0.4px;text-transform:uppercase;">${escape(opts.label)}</div>
    <div style="font-size:24px;font-weight:700;color:${TEXT_PRIM};margin-top:4px;letter-spacing:-0.02em;">${escape(opts.valueMain)}</div>
    ${opts.valueSub ? `<div style="font-size:12px;color:${TEXT_MUTED};margin-top:2px;">${escape(opts.valueSub)}</div>` : ""}
    <div style="font-size:13px;color:${color};font-weight:700;margin-top:8px;">${arrow} ${formatPct(opts.evol)}${opts.evolEur !== undefined ? ` &nbsp;·&nbsp; ${formatEur(opts.evolEur, true)}` : ""}</div>
  </td></tr>
</table>`;
}

/** Ligne d'une "tendance" (magasin, famille, evol, €) */
export function trendRow(opts: {
  magasin: string;
  famille: string;
  secteur?: string | null;
  evol: number;
  caEnJeu: number;
  streak?: number;
  isLast?: boolean;
}): string {
  const isPos = opts.caEnJeu >= 0;
  const color = isPos ? SUCCESS : DANGER;
  const border = opts.isLast ? "" : `border-bottom:1px solid ${BORDER};`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${border}">
  <tr>
    <td style="padding:12px 0;vertical-align:top;">
      <div style="font-size:13px;font-weight:600;color:${TEXT_PRIM};line-height:1.3;">${escape(opts.magasin)}</div>
      <div style="font-size:12px;color:${TEXT_MUTED};margin-top:2px;line-height:1.3;">${escape(opts.famille)}${opts.secteur && opts.secteur !== opts.famille ? ` · ${escape(opts.secteur)}` : ""}</div>
      ${opts.streak && opts.streak >= 2 ? `<div style="font-size:11px;color:${WARNING};font-weight:600;margin-top:3px;">↳ ${opts.streak} semaine${opts.streak > 1 ? "s" : ""} d'affilée</div>` : ""}
    </td>
    <td align="right" style="padding:12px 0;vertical-align:top;white-space:nowrap;">
      <div style="font-size:14px;font-weight:700;color:${color};line-height:1.3;">${formatPct(opts.evol)}</div>
      <div style="font-size:12px;color:${TEXT_MUTED};margin-top:2px;line-height:1.3;">${formatEur(opts.caEnJeu, true)}</div>
    </td>
  </tr>
</table>`;
}

/** Bouton CTA (link button) */
export function ctaButton(opts: { href: string; label: string }): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0;">
  <tr><td style="border-radius:9px;background:${BRAND};">
    <a href="${escape(opts.href)}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#fff;text-decoration:none;border-radius:9px;">${escape(opts.label)} →</a>
  </td></tr>
</table>`;
}

/** Bloc info compteur (ex: "12 tâches actives") */
export function statBlock(opts: { count: number; label: string; cta?: { href: string; label: string }}): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG};border-radius:10px;">
  <tr><td style="padding:14px 18px;">
    <div style="display:inline-block;vertical-align:middle;">
      <div style="font-size:22px;font-weight:700;color:${TEXT_PRIM};line-height:1;">${opts.count}</div>
      <div style="font-size:12px;color:${TEXT_MUTED};margin-top:4px;">${escape(opts.label)}</div>
    </div>
    ${opts.cta ? `<a href="${escape(opts.cta.href)}" style="float:right;font-size:13px;color:${BRAND};text-decoration:none;font-weight:600;line-height:38px;">${escape(opts.cta.label)} →</a>` : ""}
  </td></tr>
</table>`;
}

// ─── Helpers de formatage ────────────────────────────────────────────────────

export function formatEur(n: number, withSign: boolean = false): string {
  const abs = Math.abs(n);
  let str: string;
  if (abs >= 1_000_000) str = `${(n / 1_000_000).toFixed(1)} M€`;
  else if (abs >= 1_000) str = `${Math.round(n / 1_000)} k€`;
  else str = `${Math.round(n)} €`;
  if (withSign && n > 0 && !str.startsWith("+") && !str.startsWith("-")) str = `+${str}`;
  return str;
}

export function formatPct(ratio: number): string {
  const pct = ratio * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)} %`;
}

/** Échappe les caractères HTML dangereux. */
export function escape(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Format magasin lisible (UPerf -> humain via formatMagasin existant) */
export { formatMagasin } from "@/lib/data/tendancesCalculations";

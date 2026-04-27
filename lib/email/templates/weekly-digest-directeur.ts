// Template — Digest hebdomadaire DIRECTEUR.
//
// Structure (cf. décision produit Nico) :
//   1. Bandeau CA — pour chaque magasin du directeur, S{N} vs N-1
//   2. SECTION "Ce que tes données disent" → top tendances à la baisse scopées
//   3. SECTION "Ce que tu dois bouger" → tâches suivies actives
//   4. CTA dashboard

import type { DirecteurDigestPayload } from "../payload";
import {
  emailShell,
  section,
  metricBanner,
  trendRow,
  ctaButton,
  statBlock,
  formatEur,
  formatPct,
  formatMagasin,
  EMAIL_COLORS,
} from "./shared";

export interface DirecteurEmailOutput {
  subject: string;
  html: string;
  text: string;
}

export function buildDirecteurEmail(p: DirecteurDigestPayload): DirecteurEmailOutput {
  const subject = p.magasins.length === 1
    ? `[Zyouane] Semaine ${p.semaine} — récap ${formatMagasin(p.magasins[0].magasin)}`
    : `[Zyouane] Semaine ${p.semaine} — récap de tes ${p.magasins.length} magasins`;

  // Preheader : court et accrocheur, ce que les clients email affichent en preview
  const preheader = p.nbTendancesBaisse > 0
    ? `${p.nbTendancesBaisse} tendance${p.nbTendancesBaisse > 1 ? "s" : ""} à la baisse cette semaine. Voici l'essentiel.`
    : `Tout est OK cette semaine — voici ton récap.`;

  // ── Section 1 : CA par magasin ────────────────────────────────────────────
  const magasinsHtml = p.magasins.length === 0
    ? `<div style="font-size:13px;color:${EMAIL_COLORS.TEXT_MUTED};text-align:center;padding:20px 0;">
         Aucune donnée pour la semaine ${p.semaine}.
       </div>`
    : p.magasins.map((m) =>
        metricBanner({
          label: formatMagasin(m.magasin),
          valueMain: formatEur(m.ca2026),
          valueSub: `vs S${p.semaine} 2025 : ${formatEur(m.ca2025)}`,
          evol: m.evol,
          evolEur: m.ca2026 - m.ca2025,
        })
      ).join(`<div style="height:8px;line-height:8px;">&nbsp;</div>`);

  // ── Section 2 : Top tendances à la baisse (Ce que tes données disent) ─────
  const tendancesHtml = p.topBaisses.length === 0
    ? `<div style="font-size:13px;color:${EMAIL_COLORS.SUCCESS};font-weight:600;padding:8px 0;">
         ✓ Aucune tendance à la baisse significative détectée cette semaine.
       </div>`
    : p.topBaisses.map((a, i) =>
        trendRow({
          magasin: formatMagasin(a.magasin),
          famille: a.famille_caisse,
          secteur: a.secteur,
          evol: a.evol,
          caEnJeu: a.caEnJeu,
          streak: a.streak,
          isLast: i === p.topBaisses.length - 1,
        })
      ).join("");

  // ── Section 3 : Tâches suivies (Ce que tu dois bouger) ────────────────────
  const suivisHtml = statBlock({
    count: p.nbSuivisActifs,
    label: p.nbSuivisActifs === 0
      ? `Aucune tâche en cours`
      : `Tâche${p.nbSuivisActifs > 1 ? "s" : ""} active${p.nbSuivisActifs > 1 ? "s" : ""} sur ${p.magasins.length === 1 ? "ton magasin" : "tes magasins"}`,
    cta: { href: `${p.dashboardUrl.split("?")[0].replace("/dashboard", "/suivi")}`, label: "Voir mes tâches" },
  });

  // ── Body ──────────────────────────────────────────────────────────────────
  const bodyHtml = `
<tr><td style="padding:8px 28px 4px;">
  <h1 style="font-size:22px;font-weight:700;margin:0;color:${EMAIL_COLORS.TEXT_PRIM};letter-spacing:-0.02em;">Semaine ${p.semaine}</h1>
  <div style="font-size:13px;color:${EMAIL_COLORS.TEXT_MUTED};margin-top:4px;">
    ${p.dateDebut ? escapeText(formatDateRange(p.dateDebut, p.semaine)) : `Récap hebdomadaire`}
  </div>
</td></tr>

${section({
  title: "Ton CA cette semaine",
  bodyHtml: magasinsHtml,
})}

${section({
  title: "Ce que tes données disent",
  subtitle: p.nbTendancesBaisse > p.topBaisses.length
    ? `Top ${p.topBaisses.length} sur ${p.nbTendancesBaisse} tendances à la baisse — triées par CA en jeu`
    : `${p.nbTendancesBaisse} tendance${p.nbTendancesBaisse > 1 ? "s" : ""} à la baisse cette semaine`,
  bodyHtml: tendancesHtml,
})}

${section({
  title: "Ce que tu dois bouger",
  subtitle: `Tâches en cours, là où tu agis`,
  bodyHtml: suivisHtml,
})}

<tr><td align="center" style="padding:8px 28px 28px;">
  ${ctaButton({ href: p.dashboardUrl, label: "Ouvrir mon tableau de bord" })}
</td></tr>
`;

  const html = emailShell({ preheader, bodyHtml, unsubscribeUrl: p.unsubscribeUrl });
  const text = buildPlainText(p);

  return { subject, html, text };
}

// ─── Plain text alternatif (delivrabilité + accessibilité) ───────────────────

function buildPlainText(p: DirecteurDigestPayload): string {
  const lines: string[] = [];
  lines.push(`ZYOUANE — Semaine ${p.semaine}`);
  lines.push("");

  if (p.magasins.length > 0) {
    lines.push("=== Ton CA cette semaine ===");
    for (const m of p.magasins) {
      lines.push(`${formatMagasin(m.magasin)}`);
      lines.push(`  ${formatEur(m.ca2026)} (vs ${formatEur(m.ca2025)} en S${p.semaine} 2025)`);
      lines.push(`  ${formatPct(m.evol)} — ${formatEur(m.ca2026 - m.ca2025, true)}`);
      lines.push("");
    }
  } else {
    lines.push("Aucune donnée pour la semaine.");
    lines.push("");
  }

  lines.push("=== Ce que tes données disent ===");
  if (p.topBaisses.length === 0) {
    lines.push("Aucune tendance à la baisse significative cette semaine.");
  } else {
    for (const a of p.topBaisses) {
      lines.push(`- ${formatMagasin(a.magasin)} · ${a.famille_caisse}${a.secteur && a.secteur !== a.famille_caisse ? ` (${a.secteur})` : ""}`);
      lines.push(`  ${formatPct(a.evol)} · ${formatEur(a.caEnJeu, true)}${a.streak >= 2 ? ` · ${a.streak} sem. d'affilée` : ""}`);
    }
  }
  lines.push("");

  lines.push("=== Ce que tu dois bouger ===");
  lines.push(`${p.nbSuivisActifs} tâche${p.nbSuivisActifs > 1 ? "s" : ""} active${p.nbSuivisActifs > 1 ? "s" : ""}.`);
  lines.push("");

  lines.push(`Tableau de bord : ${p.dashboardUrl}`);
  lines.push("");
  lines.push(`Me désabonner : ${p.unsubscribeUrl}`);
  return lines.join("\n");
}

// Helpers locaux : on n'importe pas formatDateRange depuis tendancesCalculations
// pour éviter une dépendance cyclique avec server-only. On inline.

function formatDateRange(dateDebut: string, semaine: number): string {
  // dateDebut au format "YYYY-MM-DD"
  try {
    const start = new Date(dateDebut);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const fmt = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
    return `Du ${fmt(start)} au ${fmt(end)}`;
  } catch {
    return `Semaine ${semaine}`;
  }
}

function escapeText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Template — Digest hebdomadaire ADMIN (pilotage groupement).
//
// Audience : Nico (directeur du groupement). Question hebdo : "où ça
// va mal dans mon groupement, qui est à la peine ?".
//
// Structure :
//   1. Pouls groupement (CA + evol)
//   2. Répartition magasins (hausse / stable / baisse)
//   3. Top 5 tendances à la baisse à l'échelle du groupement
//   4. État des suivis
//   5. CTA dashboard

import type { AdminDigestPayload } from "../payload";
import {
  emailShell,
  section,
  metricBanner,
  trendRow,
  ctaButton,
  statBlock,
  formatEur,
  formatMagasin,
  EMAIL_COLORS,
} from "./shared";

export interface AdminEmailOutput {
  subject: string;
  html: string;
  text: string;
}

export function buildAdminEmail(p: AdminDigestPayload): AdminEmailOutput {
  const subject = `[Zyouane] Semaine ${p.semaine} — pilotage groupement`;
  const preheader = `${p.nbBaisse}/${p.nbHausse + p.nbStable + p.nbBaisse} magasins en baisse · ${formatEur(p.caGroupement2026 - p.caGroupement2025, true)} vs N-1`;

  // ── Section 1 : Pouls groupement ──────────────────────────────────────────
  const caHtml = metricBanner({
    label: "CA Groupement",
    valueMain: formatEur(p.caGroupement2026),
    valueSub: `vs S${p.semaine} 2025 : ${formatEur(p.caGroupement2025)}`,
    evol: p.evolGroupement,
    evolEur: p.caGroupement2026 - p.caGroupement2025,
  });

  // ── Section 2 : Répartition magasins ──────────────────────────────────────
  const repartitionHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${EMAIL_COLORS.BG};border-radius:10px;">
    <tr>
      <td style="padding:14px 18px;text-align:center;width:33%;border-right:1px solid ${EMAIL_COLORS.BORDER};">
        <div style="font-size:22px;font-weight:700;color:${EMAIL_COLORS.SUCCESS};line-height:1;">${p.nbHausse}</div>
        <div style="font-size:11px;color:${EMAIL_COLORS.TEXT_MUTED};margin-top:6px;text-transform:uppercase;letter-spacing:0.4px;">En hausse</div>
      </td>
      <td style="padding:14px 18px;text-align:center;width:34%;border-right:1px solid ${EMAIL_COLORS.BORDER};">
        <div style="font-size:22px;font-weight:700;color:${EMAIL_COLORS.TEXT_MUTED};line-height:1;">${p.nbStable}</div>
        <div style="font-size:11px;color:${EMAIL_COLORS.TEXT_MUTED};margin-top:6px;text-transform:uppercase;letter-spacing:0.4px;">Stables</div>
      </td>
      <td style="padding:14px 18px;text-align:center;width:33%;">
        <div style="font-size:22px;font-weight:700;color:${EMAIL_COLORS.DANGER};line-height:1;">${p.nbBaisse}</div>
        <div style="font-size:11px;color:${EMAIL_COLORS.TEXT_MUTED};margin-top:6px;text-transform:uppercase;letter-spacing:0.4px;">En baisse</div>
      </td>
    </tr>
  </table>`;

  // ── Section 3 : Top 5 tendances baisse groupement ─────────────────────────
  const tendancesHtml = p.topBaissesGroupement.length === 0
    ? `<div style="font-size:13px;color:${EMAIL_COLORS.SUCCESS};font-weight:600;padding:8px 0;">
         ✓ Aucune tendance à la baisse significative à l'échelle du groupement.
       </div>`
    : p.topBaissesGroupement.map((a, i) =>
        trendRow({
          magasin: formatMagasin(a.magasin),
          famille: a.famille_caisse,
          secteur: a.secteur,
          evol: a.evol,
          caEnJeu: a.caEnJeu,
          streak: a.streak,
          isLast: i === p.topBaissesGroupement.length - 1,
        })
      ).join("");

  // ── Section 4 : Suivis ────────────────────────────────────────────────────
  const dashboardBase = p.dashboardUrl.split("?")[0].replace("/dashboard", "");
  const suivisHtml = `
    <div style="margin-bottom:8px;">
      ${statBlock({
        count: p.nbSuivisActifs,
        label: `Tâche${p.nbSuivisActifs > 1 ? "s" : ""} active${p.nbSuivisActifs > 1 ? "s" : ""} (en attente + en cours)`,
        cta: { href: `${dashboardBase}/suivi`, label: "Voir le suivi" },
      })}
    </div>
    <div>
      ${statBlock({
        count: p.nbSuivisResolusCetteSemaine,
        label: `Résolue${p.nbSuivisResolusCetteSemaine > 1 ? "s" : ""} cette semaine`,
      })}
    </div>
  `;

  // ── Body ──────────────────────────────────────────────────────────────────
  const bodyHtml = `
<tr><td style="padding:8px 28px 4px;">
  <h1 style="font-size:22px;font-weight:700;margin:0;color:${EMAIL_COLORS.TEXT_PRIM};letter-spacing:-0.02em;">Pilotage groupement</h1>
  <div style="font-size:13px;color:${EMAIL_COLORS.TEXT_MUTED};margin-top:4px;">
    Semaine ${p.semaine}${p.dateDebut ? ` · ${escapeText(formatDateRange(p.dateDebut, p.semaine))}` : ""}
  </div>
</td></tr>

${section({
  title: "Pouls groupement",
  bodyHtml: caHtml,
})}

${section({
  title: "Répartition magasins",
  bodyHtml: repartitionHtml,
})}

${section({
  title: "Top tendances à la baisse",
  subtitle: `Triées par CA en jeu — toutes filiales confondues`,
  bodyHtml: tendancesHtml,
})}

${section({
  title: "État des tâches suivies",
  bodyHtml: suivisHtml,
})}

<tr><td align="center" style="padding:8px 28px 28px;">
  ${ctaButton({ href: p.dashboardUrl, label: "Ouvrir le tableau de bord" })}
</td></tr>
`;

  const html = emailShell({ preheader, bodyHtml, unsubscribeUrl: p.unsubscribeUrl });
  const text = buildPlainText(p);

  return { subject, html, text };
}

function buildPlainText(p: AdminDigestPayload): string {
  const lines: string[] = [];
  lines.push(`ZYOUANE — Pilotage groupement — Semaine ${p.semaine}`);
  lines.push("");
  lines.push("=== Pouls groupement ===");
  lines.push(`CA : ${formatEur(p.caGroupement2026)} (vs ${formatEur(p.caGroupement2025)} en N-1)`);
  lines.push(`Évolution : ${(p.evolGroupement * 100).toFixed(1)} %`);
  lines.push("");
  lines.push(`=== Magasins ===`);
  lines.push(`${p.nbHausse} en hausse · ${p.nbStable} stables · ${p.nbBaisse} en baisse`);
  lines.push("");
  lines.push("=== Top tendances à la baisse ===");
  if (p.topBaissesGroupement.length === 0) {
    lines.push("Aucune tendance significative.");
  } else {
    for (const a of p.topBaissesGroupement) {
      lines.push(`- ${formatMagasin(a.magasin)} · ${a.famille_caisse} · ${(a.evol * 100).toFixed(1)}% · ${formatEur(a.caEnJeu, true)}`);
    }
  }
  lines.push("");
  lines.push(`=== Tâches suivies ===`);
  lines.push(`${p.nbSuivisActifs} active(s) · ${p.nbSuivisResolusCetteSemaine} résolue(s) cette semaine`);
  lines.push("");
  lines.push(`Tableau de bord : ${p.dashboardUrl}`);
  return lines.join("\n");
}

function formatDateRange(dateDebut: string, semaine: number): string {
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

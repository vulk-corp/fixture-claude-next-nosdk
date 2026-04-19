// ─────────────────────────────────────────────────────────────────────────────
// Badge de fraîcheur des données CA
//
// Pill discrète positionnée à droite du titre des pages data-driven
// (Dashboard, Tendances, Suivi, Autres U). Respecte la grammaire visuelle :
//   — gauche du header = identité + état (ce composant)
//   — droite du header = actions (WeekPicker, Guide de la page)
//
// États :
//   — ok    : vert discret, tooltip avec date complète
//   — stale : orange saturé, CTA "Importer →" si admin/uploader
//   — empty : rouge, CTA "Importer →" si admin/uploader
//
// Composant de présentation pur : toute la logique métier est dans
// lib/data/freshness.ts.
// ─────────────────────────────────────────────────────────────────────────────

import Link from "next/link";
import { CheckCircle2, AlertTriangle, Inbox } from "lucide-react";
import type { FreshnessState } from "@/lib/data/freshness";

interface Props {
  state: FreshnessState;
  /** True si le user connecté peut importer (admin ou uploader). */
  canImport: boolean;
}

function formatFull(isoDate: string): string {
  return new Date(isoDate).toLocaleString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function DataFreshnessBadge({ state, canImport }: Props) {
  if (state.kind === "ok") {
    const authorPart = state.lastAuthor ? ` par ${state.lastAuthor}` : "";
    const tooltip = `S${state.lastSemaine} · ${state.lastAnnee} · importée ${formatFull(
      state.lastImportedAt,
    )}${authorPart}`;
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-[5px] rounded-md
                   text-[11.5px] font-medium text-success bg-success-light
                   border border-success/15"
        title={tooltip}
      >
        <CheckCircle2 className="w-3.5 h-3.5" />
        S{state.lastSemaine} · à jour
      </span>
    );
  }

  if (state.kind === "stale") {
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-[5px] rounded-md
                   text-[11.5px] font-medium text-warning bg-signal-long-light
                   border border-warning/25"
      >
        <AlertTriangle className="w-3.5 h-3.5" />
        Données pas à jour — dernière : S{state.lastSemaine}
        {canImport && (
          <Link
            href="/administration/imports"
            className="ml-0.5 underline underline-offset-2 hover:opacity-80 transition-opacity"
          >
            Importer →
          </Link>
        )}
      </span>
    );
  }

  // empty
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-[5px] rounded-md
                 text-[11.5px] font-medium text-danger bg-danger-light
                 border border-danger/20"
    >
      <Inbox className="w-3.5 h-3.5" />
      Aucun import
      {canImport && (
        <Link
          href="/administration/imports"
          className="ml-0.5 underline underline-offset-2 hover:opacity-80 transition-opacity"
        >
          Importer →
        </Link>
      )}
    </span>
  );
}

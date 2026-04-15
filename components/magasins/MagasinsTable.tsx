"use client";

import type { MagasinFull, Format, DataStatus } from "@/lib/data/magasins-mock";
import {
  FORMAT_LABEL,
  FORMAT_ABBR,
  LOCALISATION_LABEL,
  APPARTENANCE_LABEL,
  MOCK_DIRECTEURS,
} from "@/lib/data/magasins-mock";
import { cn } from "@/lib/utils";

interface Props {
  magasins: MagasinFull[];
  selectedId: string | null;
  onRowClick: (id: string) => void;
}

export default function MagasinsTable({ magasins, selectedId, onRowClick }: Props) {
  if (magasins.length === 0) {
    return (
      <div className="bg-surface border border-border rounded-xl px-6 py-16 text-center">
        <p className="text-sm text-text-muted">Aucun magasin ne correspond aux filtres.</p>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-border rounded-xl overflow-hidden">
      <table className="w-full text-[13.5px]">
        <thead>
          <tr>
            <Th>Magasin</Th>
            <Th>Appartenance</Th>
            <Th>Format</Th>
            <Th>Localisation</Th>
            <Th>Surface</Th>
            <Th>Directeur</Th>
            <Th>Données</Th>
          </tr>
        </thead>
        <tbody>
          {magasins.map((m) => (
            <tr
              key={m.id}
              onClick={() => onRowClick(m.id)}
              className={cn(
                "border-b border-border/60 last:border-b-0 cursor-pointer transition-colors",
                selectedId === m.id
                  ? "bg-brand-surface"
                  : "hover:bg-background-alt",
                m.archived && "opacity-50",
              )}
            >
              <td className="px-3.5 py-3">
                <div className="flex items-center gap-2.5">
                  <MagBadge format={m.format} appartenance={m.appartenance} />
                  <div>
                    <div className="font-medium text-text-primary flex items-center gap-1.5">
                      {m.nom}
                      {m.dateReprise && (
                        <span className="inline-block px-[6px] py-[1px] rounded-[10px] text-[10px] font-medium bg-signal-long-light text-signal-long">
                          Repris {formatShortDate(m.dateReprise)}
                        </span>
                      )}
                    </div>
                    {m.code && (
                      <div className="text-[11.5px] text-text-dim">{m.code}</div>
                    )}
                  </div>
                </div>
              </td>
              <td className="px-3.5 py-3">
                <AppartenanceBadge value={m.appartenance} />
              </td>
              <td className="px-3.5 py-3">
                <FormatBadge format={m.format} />
              </td>
              <td className="px-3.5 py-3">
                <div className="text-text-primary">{m.ville || "—"}</div>
                <div className="text-[11.5px] text-text-dim">
                  {m.typeLocalisation ? LOCALISATION_LABEL[m.typeLocalisation] : "—"}
                  {m.codePostal ? ` · ${m.codePostal.slice(0, 2)}` : ""}
                </div>
              </td>
              <td className="px-3.5 py-3 tabular-nums text-text-primary">
                {m.surface ? (
                  <>
                    {m.surface.toLocaleString("fr-FR")}
                    <span className="text-[11.5px] text-text-dim ml-0.5">m²</span>
                  </>
                ) : (
                  <span className="text-text-dim">—</span>
                )}
              </td>
              <td className="px-3.5 py-3">
                {m.directeurs.length > 0 ? (
                  <span>{directeurLabel(m.directeurs[0])}</span>
                ) : (
                  <span className="text-text-dim">—</span>
                )}
              </td>
              <td className="px-3.5 py-3">
                <DataStatusChip status={m.dataStatus} archived={m.archived} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Sub-components ─────────────────────────────────────────────

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="px-3.5 py-[11px] text-left text-[11px] font-semibold text-text-dim uppercase tracking-[0.06em] border-b border-border bg-background-alt whitespace-nowrap">
      {children}
    </th>
  );
}

function MagBadge({
  format,
  appartenance,
}: {
  format: Format;
  appartenance: "groupement" | "reseau";
}) {
  return (
    <div
      className={cn(
        "w-8 h-8 rounded-lg flex items-center justify-center text-[12px] font-bold shrink-0",
        appartenance === "groupement"
          ? "bg-brand/10 text-brand"
          : "bg-background-alt text-text-dim",
      )}
    >
      {FORMAT_ABBR[format]}
    </div>
  );
}

function AppartenanceBadge({ value }: { value: "groupement" | "reseau" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-[3px] rounded-full text-[12px] font-medium",
        value === "groupement"
          ? "bg-brand/10 text-brand-dark"
          : "bg-info-light text-info",
      )}
    >
      {APPARTENANCE_LABEL[value]}
    </span>
  );
}

const FORMAT_BADGE_COLORS: Record<Format, string> = {
  hyper: "bg-indigo-50 text-indigo-700 border-indigo-200",
  super: "bg-brand/10 text-brand-dark border-brand/20",
  express: "bg-amber-50 text-amber-700 border-amber-200",
  marche: "bg-purple-50 text-purple-700 border-purple-200",
};

function FormatBadge({ format }: { format: Format }) {
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-[2px] rounded-md text-[11.5px] font-medium border",
        FORMAT_BADGE_COLORS[format],
      )}
    >
      {FORMAT_LABEL[format]}
    </span>
  );
}

const STATUS_CHIP: Record<
  DataStatus | "archived",
  { dotClass: string; textClass: string; label: string }
> = {
  ok: { dotClass: "bg-success", textClass: "text-success", label: "À jour" },
  late: { dotClass: "bg-warning animate-pulse", textClass: "text-warning", label: "En retard" },
  none: { dotClass: "bg-text-dim", textClass: "text-text-dim", label: "Non raccordé" },
  archived: { dotClass: "bg-text-dim", textClass: "text-text-dim", label: "Archivé" },
};

function DataStatusChip({
  status,
  archived,
}: {
  status: DataStatus;
  archived: boolean;
}) {
  const key = archived ? "archived" : status;
  const cfg = STATUS_CHIP[key];
  return (
    <div className={cn("inline-flex items-center gap-1.5 text-[12.5px]", cfg.textClass)}>
      <span className={cn("w-[7px] h-[7px] rounded-full", cfg.dotClass)} />
      {cfg.label}
    </div>
  );
}

// ─── Helpers ───────────────────────────────────────────────────

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("fr-FR", { month: "2-digit", year: "numeric" });
  } catch {
    return iso;
  }
}

function directeurLabel(id: string): string {
  return MOCK_DIRECTEURS.find((d) => d.id === id)?.label ?? id;
}

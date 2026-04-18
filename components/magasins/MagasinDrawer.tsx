"use client";

import { useEffect, useState } from "react";
import {
  X,
  Pencil,
  Check,
  ShoppingCart,
  Truck,
  UtensilsCrossed,
  CarFront,
  Fuel,
  Trash2,
  Send,
  Archive,
  ArchiveRestore,
} from "lucide-react";
import type {
  MagasinFull,
  Appartenance,
  Format,
  Enseigne,
  TypeLocalisation,
  MagasinNote,
  MagasinServices,
} from "@/lib/data/magasins-mock";
import {
  APPARTENANCE_LABEL,
  ENSEIGNE_LABEL,
  FORMAT_LABEL,
  LOCALISATION_LABEL,
} from "@/lib/data/magasins-mock";
import { cn } from "@/lib/utils";

interface Props {
  magasin: MagasinFull;
  directeurs: { id: string; label: string }[];
  onClose: () => void;
  onUpdate: (updated: MagasinFull) => void;
  onArchive: () => void;
}

export default function MagasinDrawer({
  magasin,
  directeurs,
  onClose,
  onUpdate,
  onArchive,
}: Props) {
  // Close on escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const [draftNote, setDraftNote] = useState("");

  // ─── Helpers d'update partiel ─────────────────────────────
  function patch<K extends keyof MagasinFull>(key: K, value: MagasinFull[K]) {
    onUpdate({ ...magasin, [key]: value });
  }
  function patchServices(key: keyof MagasinServices, value: boolean) {
    onUpdate({ ...magasin, services: { ...magasin.services, [key]: value } });
  }
  function addNote() {
    const txt = draftNote.trim();
    if (!txt) return;
    const note: MagasinNote = {
      id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `n-${Date.now()}`,
      date: new Date().toISOString(),
      author: "Nicolas Venet", // plus tard : user courant
      text: txt,
    };
    onUpdate({ ...magasin, notes: [note, ...magasin.notes] });
    setDraftNote("");
  }
  function deleteNote(id: string) {
    onUpdate({ ...magasin, notes: magasin.notes.filter((n) => n.id !== id) });
  }

  const dataChip = archivedOrStatusChip(magasin);

  return (
    <div className="fixed inset-0 z-40">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/15"
        onClick={onClose}
      />

      {/* Drawer */}
      <aside
        className="absolute top-0 right-0 bottom-0 w-[480px] max-w-[92vw]
                   bg-surface border-l border-border shadow-2xl
                   flex flex-col"
        role="dialog"
        aria-label={`Fiche ${magasin.nom}`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className={cn(
                  "inline-flex items-center px-2.5 py-[3px] rounded-full text-[12px] font-medium",
                  magasin.appartenance === "groupement"
                    ? "bg-brand/10 text-brand-dark"
                    : "bg-info-light text-info",
                )}
              >
                {APPARTENANCE_LABEL[magasin.appartenance]}
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 px-2 py-[2px] rounded-full text-[11.5px] font-medium border",
                  dataChip.className,
                )}
              >
                <span className={cn("w-[6px] h-[6px] rounded-full", dataChip.dotClass)} />
                {dataChip.label}
              </span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-text-primary leading-tight truncate">
              {magasin.nom}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-background transition-colors"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">

          {/* ─── Informations ───────────────── */}
          <Section title="Informations">
            <EditableText
              label="Nom"
              value={magasin.nom}
              onChange={(v) => patch("nom", v)}
              placeholder="Nom du magasin"
            />
            <EditableText
              label="Code magasin"
              value={magasin.code ?? ""}
              onChange={(v) => patch("code", v || undefined)}
              placeholder="—"
            />
            <EditableText
              label="Ville"
              value={magasin.ville}
              onChange={(v) => patch("ville", v)}
              placeholder="Ville"
            />
            <EditableText
              label="Code postal"
              value={magasin.codePostal ?? ""}
              onChange={(v) => patch("codePostal", v || undefined)}
              placeholder="—"
            />
            <EditableSelect<Appartenance>
              label="Appartenance"
              value={magasin.appartenance}
              options={[
                { value: "groupement", label: APPARTENANCE_LABEL.groupement },
                { value: "reseau", label: APPARTENANCE_LABEL.reseau },
              ]}
              onChange={(v) => patch("appartenance", v)}
              renderValue={(v) => APPARTENANCE_LABEL[v]}
            />
            <EditableSelect<Enseigne>
              label="Enseigne"
              value={magasin.enseigne ?? "cooperative-u"}
              options={[
                { value: "cooperative-u", label: ENSEIGNE_LABEL["cooperative-u"] },
                { value: "monoprix", label: ENSEIGNE_LABEL.monoprix },
              ]}
              onChange={(v) => patch("enseigne", v)}
              renderValue={(v) => ENSEIGNE_LABEL[v]}
            />
            <EditableSelect<Format>
              label="Format"
              value={magasin.format}
              options={(["hyper", "super", "express", "marche"] as Format[]).map((f) => ({
                value: f,
                label: FORMAT_LABEL[f],
              }))}
              onChange={(v) => patch("format", v)}
              renderValue={(v) => FORMAT_LABEL[v]}
            />
            <EditableSelect<TypeLocalisation | "">
              label="Type de localisation"
              value={magasin.typeLocalisation ?? ""}
              options={[
                { value: "", label: "—" },
                { value: "urbain", label: LOCALISATION_LABEL.urbain },
                { value: "periurbain", label: LOCALISATION_LABEL.periurbain },
                { value: "rural", label: LOCALISATION_LABEL.rural },
              ]}
              onChange={(v) => patch("typeLocalisation", (v as TypeLocalisation) || undefined)}
              renderValue={(v) => (v ? LOCALISATION_LABEL[v as TypeLocalisation] : "—")}
            />
            <EditableNumber
              label="Surface de vente"
              value={magasin.surface}
              suffix="m²"
              onChange={(v) => patch("surface", v)}
            />
          </Section>

          {/* ─── Services ────────────────────── */}
          <Section title="Services">
            <ToggleRow
              icon={<ShoppingCart className="w-[13px] h-[13px]" />}
              label="Drive"
              value={magasin.services.drive}
              onChange={(v) => patchServices("drive", v)}
            />
            <ToggleRow
              icon={<Truck className="w-[13px] h-[13px]" />}
              label="Livraison à domicile"
              value={magasin.services.livraison}
              onChange={(v) => patchServices("livraison", v)}
            />
            <ToggleRow
              icon={<UtensilsCrossed className="w-[13px] h-[13px]" />}
              label="Traiteur"
              value={magasin.services.traiteur}
              onChange={(v) => patchServices("traiteur", v)}
            />
            <ToggleRow
              icon={<CarFront className="w-[13px] h-[13px]" />}
              label="Location de voitures"
              value={magasin.services.location}
              onChange={(v) => patchServices("location", v)}
            />
            <ToggleRow
              icon={<Fuel className="w-[13px] h-[13px]" />}
              label="Station service"
              value={magasin.services.stationService}
              onChange={(v) => patchServices("stationService", v)}
            />
          </Section>

          {/* ─── Contexte temporel ──────────── */}
          <Section title="Contexte">
            <EditableText
              label="Date d'ouverture"
              value={magasin.dateOuverture ?? ""}
              onChange={(v) => patch("dateOuverture", v || undefined)}
              placeholder="Année ou date (ex. 1998)"
            />
            <EditableText
              label="Dernière rénovation"
              value={magasin.dateRenovation ?? ""}
              onChange={(v) => patch("dateRenovation", v || undefined)}
              placeholder="Année ou date"
            />
            <EditableText
              label="Date de reprise"
              value={magasin.dateReprise ?? ""}
              onChange={(v) => patch("dateReprise", v || undefined)}
              placeholder="— aucune —"
              emptyHint="— aucune —"
            />
          </Section>

          {/* ─── Ingestion CA ─────────────────── */}
          <Section title="Ingestion CA">
            <EditableText
              label="Nom UPERF"
              value={magasin.nomUperf ?? ""}
              onChange={(v) => patch("nomUperf", v || undefined)}
              placeholder="Ex. VAUCRESSON"
              emptyHint="— non mappé —"
            />
            <p className="px-2.5 pt-1 pb-0.5 text-[11.5px] text-text-dim leading-snug">
              Nom exact tel qu&apos;il apparaît dans les exports Excel UPERF.
              Sert de clé de matching à l&apos;import hebdomadaire du CA.
              {!magasin.nomUperf && (
                <>
                  {" "}
                  <span className="text-warning font-medium">
                    Si vide, le magasin ne sera pas reconnu lors de l&apos;import.
                  </span>
                </>
              )}
            </p>
          </Section>

          {/* ─── Pilotage ───────────────────── */}
          <Section title="Pilotage">
            <EditableSelect<string>
              label="Directeur rattaché"
              value={magasin.directeurs[0] ?? ""}
              options={[
                { value: "", label: "— Aucun —" },
                ...directeurs.map((d) => ({ value: d.id, label: d.label })),
              ]}
              onChange={(v) => patch("directeurs", v ? [v] : [])}
              renderValue={(v) =>
                v ? directeurs.find((d) => d.id === v)?.label ?? v : "— Aucun —"
              }
            />
          </Section>

          {/* ─── Notes ──────────────────────── */}
          <Section title="Notes & consignes">
            {magasin.notes.length > 0 && (
              <ul className="flex flex-col gap-2 mb-3">
                {magasin.notes.map((n) => (
                  <li
                    key={n.id}
                    className="bg-background-alt border border-border rounded-lg px-3 py-2.5"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-text-dim mb-1">
                      <span className="font-semibold text-text-muted">
                        {formatNoteDate(n.date)}
                      </span>
                      <span className="flex-1">· {n.author}</span>
                      <button
                        onClick={() => deleteNote(n.id)}
                        className="p-0.5 rounded hover:bg-danger-light hover:text-danger transition"
                        aria-label="Supprimer la note"
                      >
                        <Trash2 className="w-[11px] h-[11px]" />
                      </button>
                    </div>
                    <p className="text-[12.5px] text-text-primary leading-snug whitespace-pre-wrap">
                      {n.text}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <div className="relative border border-border rounded-lg bg-background-alt focus-within:border-brand focus-within:bg-surface focus-within:ring-[3px] focus-within:ring-brand/10 transition">
              <textarea
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="Ajouter une note (datée automatiquement)…"
                rows={3}
                className="w-full bg-transparent border-none outline-none resize-none px-3 pt-2.5 pb-9 text-[12.5px] text-text-primary placeholder:text-text-dim"
              />
              <div className="absolute bottom-1.5 right-1.5">
                <button
                  type="button"
                  onClick={addNote}
                  disabled={!draftNote.trim()}
                  className={cn(
                    "inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition",
                    draftNote.trim()
                      ? "bg-brand text-white hover:opacity-90"
                      : "bg-brand/40 text-white cursor-not-allowed",
                  )}
                >
                  <Send className="w-[11px] h-[11px]" />
                  Publier
                </button>
              </div>
            </div>
          </Section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border flex items-center justify-between bg-surface">
          <span className="text-[11px] text-text-dim">
            Modifié le {formatNoteDate(magasin.updatedAt)}
          </span>
          <button
            onClick={onArchive}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium rounded-lg border transition",
              magasin.archived
                ? "text-success border-success/30 hover:bg-success/10"
                : "text-danger border-danger/30 hover:bg-danger-light",
            )}
          >
            {magasin.archived ? (
              <>
                <ArchiveRestore className="w-3.5 h-3.5" /> Réactiver
              </>
            ) : (
              <>
                <Archive className="w-3.5 h-3.5" /> Archiver
              </>
            )}
          </button>
        </div>
      </aside>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-[11px] font-bold text-text-dim uppercase tracking-[0.08em] mb-2.5">
        {title}
      </h3>
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

/** Ligne éditable générique texte */
function EditableText({
  label,
  value,
  placeholder,
  emptyHint,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  emptyHint?: string;
  onChange: (v: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  function start() {
    setDraft(value);
    setEditing(true);
  }
  function save() {
    onChange(draft.trim());
    setEditing(false);
  }

  if (editing) {
    return (
      <FieldRow label={label}>
        <div className="flex items-center gap-1.5 flex-1 justify-end">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              if (e.key === "Escape") setEditing(false);
            }}
            placeholder={placeholder}
            className="flex-1 px-2 py-1 text-[13px] text-text-primary bg-surface border border-brand rounded-md outline-none"
          />
          <button
            onClick={save}
            className="p-1 rounded-md text-brand hover:bg-brand/10"
            aria-label="Valider"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        </div>
      </FieldRow>
    );
  }

  const displayed = value?.trim().length ? value : emptyHint ?? placeholder ?? "—";
  const isEmpty = !value?.trim().length;

  return (
    <FieldRow label={label} onClick={start}>
      <span
        className={cn(
          "text-[13px] font-medium text-right truncate",
          isEmpty ? "text-text-dim italic font-normal" : "text-text-primary",
        )}
      >
        {displayed}
      </span>
      <Pencil className="w-3 h-3 text-text-dim opacity-0 group-hover:opacity-100 transition" />
    </FieldRow>
  );
}

/** Ligne éditable numérique (m²) */
function EditableNumber({
  label,
  value,
  suffix,
  onChange,
}: {
  label: string;
  value?: number;
  suffix?: string;
  onChange: (v?: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value?.toString() ?? "");

  function start() {
    setDraft(value?.toString() ?? "");
    setEditing(true);
  }
  function save() {
    const n = Number(draft);
    onChange(Number.isFinite(n) && n > 0 ? n : undefined);
    setEditing(false);
  }

  if (editing) {
    return (
      <FieldRow label={label}>
        <div className="flex items-center gap-1.5 flex-1 justify-end">
          <input
            autoFocus
            type="number"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              if (e.key === "Escape") setEditing(false);
            }}
            className="w-28 px-2 py-1 text-[13px] text-text-primary bg-surface border border-brand rounded-md outline-none"
          />
          <button
            onClick={save}
            className="p-1 rounded-md text-brand hover:bg-brand/10"
            aria-label="Valider"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        </div>
      </FieldRow>
    );
  }

  return (
    <FieldRow label={label} onClick={start}>
      <span
        className={cn(
          "text-[13px] font-medium text-right tabular-nums",
          value ? "text-text-primary" : "text-text-dim italic font-normal",
        )}
      >
        {value ? (
          <>
            {value.toLocaleString("fr-FR")}
            {suffix && <span className="text-text-dim ml-1">{suffix}</span>}
          </>
        ) : (
          "—"
        )}
      </span>
      <Pencil className="w-3 h-3 text-text-dim opacity-0 group-hover:opacity-100 transition" />
    </FieldRow>
  );
}

/** Ligne éditable select */
function EditableSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  renderValue,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  renderValue: (v: T) => string;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <FieldRow label={label}>
        <select
          autoFocus
          value={value}
          onChange={(e) => {
            onChange(e.target.value as T);
            setEditing(false);
          }}
          onBlur={() => setEditing(false)}
          className="px-2 py-1 text-[13px] text-text-primary bg-surface border border-brand rounded-md outline-none"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </FieldRow>
    );
  }

  return (
    <FieldRow label={label} onClick={() => setEditing(true)}>
      <span className="text-[13px] font-medium text-right text-text-primary truncate">
        {renderValue(value)}
      </span>
      <Pencil className="w-3 h-3 text-text-dim opacity-0 group-hover:opacity-100 transition" />
    </FieldRow>
  );
}

/** Wrapper de ligne — hover + click-to-edit */
function FieldRow({
  label,
  children,
  onClick,
}: {
  label: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "group flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg transition-colors",
        onClick && "cursor-pointer hover:bg-background-alt",
      )}
    >
      <span className="text-[12.5px] text-text-muted shrink-0">{label}</span>
      <div className="flex items-center gap-1.5 flex-1 justify-end min-w-0">
        {children}
      </div>
    </div>
  );
}

function ToggleRow({
  icon,
  label,
  value,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-background-alt transition-colors">
      <div className="flex items-center gap-2">
        <div className="w-[26px] h-[26px] rounded-md bg-background-alt flex items-center justify-center text-text-muted">
          {icon}
        </div>
        <span className="text-[13px] text-text-primary">{label}</span>
      </div>
      <button
        type="button"
        onClick={() => onChange(!value)}
        role="switch"
        aria-checked={value}
        className={cn(
          "relative w-8 h-[18px] rounded-full transition-colors",
          value ? "bg-brand" : "bg-border",
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] left-[2px] w-[14px] h-[14px] bg-white rounded-full shadow transition-transform",
            value && "translate-x-[14px]",
          )}
        />
      </button>
    </div>
  );
}

// ─── Helpers ────────────────────────────────────────────────

function archivedOrStatusChip(m: MagasinFull): {
  label: string;
  className: string;
  dotClass: string;
} {
  if (m.archived) {
    return {
      label: "Archivé",
      className: "bg-background-alt text-text-dim border-border",
      dotClass: "bg-text-dim",
    };
  }
  switch (m.dataStatus) {
    case "ok":
      return {
        label: "Données à jour",
        className: "bg-success-light text-success border-success/20",
        dotClass: "bg-success",
      };
    case "late":
      return {
        label: "Données en retard",
        className: "bg-signal-long-light text-signal-long border-signal-long/30",
        dotClass: "bg-warning",
      };
    case "none":
      return {
        label: "Non raccordé",
        className: "bg-background-alt text-text-dim border-border",
        dotClass: "bg-text-dim",
      };
  }
}

function formatNoteDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { Appartenance, Format } from "@/lib/data/magasins-mock";
import { APPARTENANCE_LABEL, FORMAT_LABEL } from "@/lib/data/magasins-mock";
import { cn } from "@/lib/utils";

export interface MagasinQuickAddPayload {
  nom: string;
  ville: string;
  appartenance: Appartenance;
  format: Format;
  directeur?: string;
  /** Transmis uniquement si la modale est ouverte depuis le flow d'import UPERF. */
  nom_uperf?: string;
}

interface Props {
  directeurs: { id: string; label: string }[];
  onClose: () => void;
  /**
   * Handler synchrone historique (page Gérer les magasins, mocks client).
   * Si `onSubmitAsync` est fourni, il est prioritaire.
   */
  onSubmit?: (data: MagasinQuickAddPayload) => void;
  /**
   * Handler asynchrone — Server Action par exemple. Si fourni,
   * le modal reste monté en état "busy" pendant l'appel, affiche les erreurs,
   * et se ferme lui-même au succès.
   */
  onSubmitAsync?: (data: MagasinQuickAddPayload) => Promise<void>;
  /**
   * Nom UPERF pré-rempli issu du fichier Excel — affiché en tête du formulaire,
   * en lecture seule. Déclenche aussi le pré-remplissage du champ Nom avec
   * une version "title-cased" pour gagner du temps à l'uploader.
   */
  nomUperfPreset?: string;
  /** Label du bouton primaire (défaut : "Ajouter"). */
  submitLabel?: string;
}

const APPARTENANCE_OPTIONS: Appartenance[] = ["groupement", "reseau"];
const FORMAT_OPTIONS: Format[] = ["hyper", "super", "express", "marche"];

/** Transforme "LE CHESNAY POTTIER SU" → "Le Chesnay Pottier". */
function titleCaseFromUperf(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b(su|hu|mu|ue)\b/g, "") // retire suffixes SU / HU / MU / UE
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 2 ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ")
    .trim();
}

export default function MagasinQuickAddModal({
  directeurs,
  onClose,
  onSubmit,
  onSubmitAsync,
  nomUperfPreset,
  submitLabel = "Ajouter",
}: Props) {
  const [nom, setNom] = useState(() =>
    nomUperfPreset ? titleCaseFromUperf(nomUperfPreset) : "",
  );
  const [ville, setVille] = useState("");
  const [appartenance, setAppartenance] = useState<Appartenance>("groupement");
  const [format, setFormat] = useState<Format>("super");
  const [directeur, setDirecteur] = useState<string>("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit =
    !isBusy && nom.trim().length > 0 && ville.trim().length > 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    const payload: MagasinQuickAddPayload = {
      nom: nom.trim(),
      ville: ville.trim(),
      appartenance,
      format,
      directeur: directeur || undefined,
      nom_uperf: nomUperfPreset,
    };

    if (onSubmitAsync) {
      setIsBusy(true);
      setError(null);
      try {
        await onSubmitAsync(payload);
        // Le parent se charge de fermer (pour pouvoir rafraîchir avant).
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erreur inattendue");
        setIsBusy(false);
      }
    } else if (onSubmit) {
      onSubmit(payload);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/35 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative bg-surface rounded-xl border border-border shadow-xl w-full max-w-md">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-base font-semibold text-text-primary">
            Ajouter un nouveau magasin
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-background transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="px-5 py-4 space-y-4">
          {nomUperfPreset && (
            <div className="rounded-lg border border-brand/30 bg-brand-surface/50 px-3 py-2.5 text-[12.5px] text-text-primary leading-snug">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-brand-dark mb-1">
                Nom UPERF (issu du fichier Excel)
              </div>
              <div className="font-mono text-[13px] text-text-primary">
                {nomUperfPreset}
              </div>
              <div className="text-[11.5px] text-text-muted mt-1">
                Ce nom sera enregistré sur la fiche magasin — les prochains imports
                le reconnaîtront automatiquement.
              </div>
            </div>
          )}

          <Field label="Nom" required>
            <input
              autoFocus
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder="Ex. Super U Vaucresson"
              className="quick-input"
              disabled={isBusy}
            />
          </Field>

          <Field label="Ville" required>
            <input
              value={ville}
              onChange={(e) => setVille(e.target.value)}
              placeholder="Vaucresson"
              className="quick-input"
            />
          </Field>

          <Field label="Appartenance" required>
            <div className="flex gap-1.5">
              {APPARTENANCE_OPTIONS.map((opt) => (
                <Chip
                  key={opt}
                  selected={appartenance === opt}
                  onClick={() => setAppartenance(opt)}
                >
                  {APPARTENANCE_LABEL[opt]}
                </Chip>
              ))}
            </div>
          </Field>

          <Field label="Format" required>
            <div className="flex gap-1.5 flex-wrap">
              {FORMAT_OPTIONS.map((opt) => (
                <Chip
                  key={opt}
                  selected={format === opt}
                  onClick={() => setFormat(opt)}
                >
                  {FORMAT_LABEL[opt]}
                </Chip>
              ))}
            </div>
          </Field>

          <Field label="Directeur rattaché">
            <select
              value={directeur}
              onChange={(e) => setDirecteur(e.target.value)}
              className="quick-input"
            >
              <option value="">— Aucun pour l'instant —</option>
              {directeurs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </Field>

          {/* Message d'erreur (flow async uniquement) */}
          {error && (
            <div className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-[12.5px] text-danger">
              {error}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-border -mx-5 px-5">
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              className="px-4 py-2 text-sm font-medium text-text-muted hover:text-text-primary hover:bg-background rounded-lg transition disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={cn(
                "px-4 py-2 text-sm font-medium text-white rounded-lg transition",
                canSubmit ? "bg-brand hover:opacity-90" : "bg-brand/40 cursor-not-allowed",
              )}
            >
              {isBusy ? "Création…" : submitLabel}
            </button>
          </div>
        </form>
      </div>

      {/* Styles utilitaires scoped via global tailwind */}
      <style jsx>{`
        .quick-input {
          display: block;
          width: 100%;
          padding: 8px 12px;
          border: 1px solid #E2E6EA;
          border-radius: 8px;
          background: #FAFBFC;
          font-size: 13.5px;
          color: #1A1D23;
          outline: none;
          transition: all 0.15s;
        }
        .quick-input:focus {
          border-color: #0CBDB5;
          background: #fff;
          box-shadow: 0 0 0 3px rgba(12, 189, 181, 0.1);
        }
      `}</style>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────────────

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-[13px] font-medium text-text-primary mb-1.5">
        {label}
        {required && <span className="text-danger ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "px-3 py-1.5 rounded-md text-[12.5px] border transition-colors",
        selected
          ? "bg-brand-surface border-brand text-brand-dark font-medium"
          : "bg-background-alt border-border text-text-primary hover:border-brand",
      )}
    >
      {children}
    </button>
  );
}

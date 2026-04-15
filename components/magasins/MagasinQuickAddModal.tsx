"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { Appartenance, Format } from "@/lib/data/magasins-mock";
import { APPARTENANCE_LABEL, FORMAT_LABEL } from "@/lib/data/magasins-mock";
import { cn } from "@/lib/utils";

interface Props {
  directeurs: { id: string; label: string }[];
  onClose: () => void;
  onSubmit: (data: {
    nom: string;
    ville: string;
    appartenance: Appartenance;
    format: Format;
    directeur?: string;
  }) => void;
}

const APPARTENANCE_OPTIONS: Appartenance[] = ["groupement", "reseau"];
const FORMAT_OPTIONS: Format[] = ["hyper", "super", "express", "marche"];

export default function MagasinQuickAddModal({ directeurs, onClose, onSubmit }: Props) {
  const [nom, setNom] = useState("");
  const [ville, setVille] = useState("");
  const [appartenance, setAppartenance] = useState<Appartenance>("groupement");
  const [format, setFormat] = useState<Format>("super");
  const [directeur, setDirecteur] = useState<string>("");

  const canSubmit = nom.trim().length > 0 && ville.trim().length > 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      nom: nom.trim(),
      ville: ville.trim(),
      appartenance,
      format,
      directeur: directeur || undefined,
    });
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
          <Field label="Nom" required>
            <input
              autoFocus
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder="Ex. Super U Vaucresson"
              className="quick-input"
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

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-border -mx-5 px-5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-text-muted hover:text-text-primary hover:bg-background rounded-lg transition"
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
              Ajouter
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

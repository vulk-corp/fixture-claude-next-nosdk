"use client";

// ============================================================
// ResoluModal — modal de clôture de suivi avec synthèse d'action
// ============================================================
// Contrat serveur (migration 006) : passer un suivi en statut 'resolu' exige
// un resolved_summary texte non-vide ("qu'as-tu fait ?"). Cette modal capture
// ce résumé avant d'appeler la mutation.
//
// Utilisée par :
//   - SidePanel.tsx     (chip "Résolu" de /tendances)
//   - AutresUSidePanel.tsx (chip "Visité" de /tendances/autres-u, qui mappe
//                           aussi sur statut='resolu' côté BDD)
// ============================================================

import { useEffect, useRef, useState } from "react";
import { X, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface ResoluModalProps {
  isOpen: boolean;
  /** Verbe de l'action ("Résolu" pour /tendances, "Visité" pour AutresU) */
  actionLabel?: string;
  /** Label du CTA principal dans la modal */
  primaryLabel?: string;
  /** Appelé avec le résumé trimmé si l'user valide — déclenche la mutation côté parent */
  onConfirm: (summary: string) => void | Promise<void>;
  onClose: () => void;
  /** Désactive le bouton de validation pendant la mutation */
  submitting?: boolean;
}

export default function ResoluModal({
  isOpen,
  actionLabel = "Clôturer",
  primaryLabel = "Clôturer le suivi",
  onConfirm,
  onClose,
  submitting = false,
}: ResoluModalProps) {
  const [summary, setSummary] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Reset du champ à chaque ouverture
  useEffect(() => {
    if (isOpen) {
      setSummary("");
      // Focus auto au prochain tick (après le render de la modal)
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Escape ferme la modal
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const trimmed = summary.trim();
  const canSubmit = trimmed.length > 0 && !submitting;

  const handleSubmit = () => {
    if (!canSubmit) return;
    void onConfirm(trimmed);
  };

  return (
    <>
      {/* Backdrop — z-index plus haut que le SidePanel (z-50) */}
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-sm z-[60]"
        onClick={submitting ? undefined : onClose}
      />

      {/* Modal centrée */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[61] bg-surface rounded-xl border border-border shadow-2xl w-[460px] max-w-[92vw] overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resolu-modal-title"
      >
        {/* Header */}
        <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-border">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-success/15 flex items-center justify-center text-success flex-shrink-0 mt-0.5">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="resolu-modal-title"
                className="text-[15px] font-bold text-text-primary leading-tight"
              >
                {actionLabel} ce suivi
              </h2>
              <p className="text-[12px] text-text-dim mt-0.5">
                Quelle action as-tu prise pour résoudre la tendance&nbsp;?
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="w-7 h-7 rounded-lg border border-border bg-surface flex items-center justify-center text-text-dim hover:text-text-muted hover:bg-background transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
            aria-label="Fermer"
          >
            <X className="w-3 h-3" strokeWidth={2.5} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4">
          <textarea
            ref={textareaRef}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") handleSubmit();
            }}
            placeholder="Ex. : J'ai rappelé le fournisseur, livraison débloquée pour mardi. Stock sera à jour jeudi matin."
            maxLength={5000}
            className="w-full px-3 py-2.5 rounded-lg border border-border bg-background text-[13px] text-text-primary resize-none h-[100px] outline-none focus:border-brand focus:bg-surface font-sans transition-colors"
          />
          <div className="flex items-center justify-between mt-2">
            <span className="text-[11px] text-text-dim">
              Cmd/Ctrl + Entrée pour valider
            </span>
            <span
              className={cn(
                "text-[11px] tabular-nums",
                trimmed.length > 0 ? "text-text-dim" : "text-text-dim/60",
              )}
            >
              {summary.length}/5000
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 bg-background-alt border-t border-border">
          <button
            onClick={onClose}
            disabled={submitting}
            className="px-3.5 py-[6px] rounded-lg border border-border bg-surface text-[12.5px] font-medium text-text-muted hover:bg-background transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Annuler
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className={cn(
              "px-3.5 py-[6px] rounded-lg text-[12.5px] font-semibold transition-colors",
              canSubmit
                ? "bg-success text-white hover:bg-success/90"
                : "bg-success/30 text-white cursor-not-allowed",
            )}
          >
            {submitting ? "En cours…" : primaryLabel}
          </button>
        </div>
      </div>
    </>
  );
}

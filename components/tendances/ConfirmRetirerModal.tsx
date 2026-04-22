"use client";

// ============================================================
// ConfirmRetirerModal — garde-fou UX avant de retirer un suivi
// ============================================================
// Cas d'usage : un suivi est une ressource partagée au niveau du magasin.
// Si un admin groupement clique "Retirer" sur un suivi attribué à un autre
// utilisateur (typiquement le directeur du magasin), on affiche cette modal
// pour éviter de fermer accidentellement le travail de quelqu'un d'autre.
//
// Montée depuis TendancesView / AutresUView / SuiviView quand
//   detail.responsable.id !== currentUserId && detail.responsable !== null
//
// Si le user retire SON PROPRE suivi → pas de modal, action directe.
// ============================================================

import { useEffect } from "react";
import { X, AlertTriangle } from "lucide-react";

interface ConfirmRetirerModalProps {
  isOpen: boolean;
  /** Prénom + Nom du responsable actuel (pour le message) */
  responsableLabel: string;
  /** Appelé si l'utilisateur confirme — déclenche retirerSuivi côté parent */
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
  submitting?: boolean;
}

export default function ConfirmRetirerModal({
  isOpen,
  responsableLabel,
  onConfirm,
  onClose,
  submitting = false,
}: ConfirmRetirerModalProps) {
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
        aria-labelledby="confirm-retirer-title"
      >
        {/* Header */}
        <div className="flex items-start justify-between px-5 pt-4 pb-3 border-b border-border">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-warning/15 flex items-center justify-center text-warning flex-shrink-0 mt-0.5">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="confirm-retirer-title"
                className="text-[15px] font-bold text-text-primary leading-tight"
              >
                Retirer ce suivi&nbsp;?
              </h2>
              <p className="text-[12px] text-text-dim mt-0.5">
                Ce suivi est attribué à {responsableLabel}.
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
          <p className="text-[13px] text-text-muted leading-relaxed">
            Un suivi est partagé entre toi et les autres personnes affectées à
            ce magasin. Le retirer va le fermer pour tout le monde — y compris
            pour <span className="font-semibold text-text-primary">{responsableLabel}</span>.
          </p>
          <p className="text-[12.5px] text-text-dim mt-2.5 leading-relaxed">
            Si ce n&apos;est pas ce que tu veux, clique <span className="font-medium">Annuler</span>.
            Tu peux aussi simplement changer le statut du suivi (résolu, ignoré) ou
            le réassigner depuis le panneau de droite.
          </p>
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
            onClick={() => void onConfirm()}
            disabled={submitting}
            className="px-3.5 py-[6px] rounded-lg text-[12.5px] font-semibold bg-danger text-white hover:bg-danger/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? "En cours…" : "Retirer quand même"}
          </button>
        </div>
      </div>
    </>
  );
}

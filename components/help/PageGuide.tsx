"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { HelpCircle, X, MessageSquare, AlertTriangle } from "lucide-react";
import type { PageGuide } from "@/lib/help/types";
import { cn } from "@/lib/utils";

/**
 * Bouton "Guide de la page" + panneau latéral droit qui décrit
 *   ① Objectif de la page
 *   ② Termes clés
 *   ③ Quand agir
 *
 * À placer dans le header de chaque page, à droite du titre, avant les
 * autres contrôles (WeekPicker, Méthodologie, etc.).
 *
 * Voir : nextjs-app/docs/guide-aide-contextuelle.md §3
 */
interface PageGuideProps {
  /** Contenu du guide importé depuis `lib/help/<page>.ts`. */
  guide: PageGuide;
  /** Optionnel : compact = pas de label texte, juste l'icône (sur très petits headers). */
  compact?: boolean;
}

export default function PageGuide({ guide, compact = false }: PageGuideProps) {
  const [open, setOpen] = useState(false);

  // Empêcher le scroll du body quand le panneau est ouvert
  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  // Escape pour fermer
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-[9px] border border-border bg-surface text-text-muted",
          "text-[12.5px] font-semibold transition-colors",
          "hover:border-brand hover:text-brand hover:bg-brand-surface",
          compact ? "px-2 py-2" : "px-3 py-2",
        )}
        aria-label="Ouvrir le guide de la page"
      >
        <HelpCircle className="w-3.5 h-3.5" />
        {!compact && <span>Guide de la page</span>}
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <GuidePanel guide={guide} onClose={() => setOpen(false)} />,
            document.body,
          )
        : null}
    </>
  );
}

// ─── Panneau latéral ──────────────────────────────────────────────────────────
function GuidePanel({ guide, onClose }: { guide: PageGuide; onClose: () => void }) {
  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black/30 z-[900] animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <aside
        className={cn(
          "fixed top-0 right-0 h-screen w-[400px] max-w-full bg-surface border-l border-border z-[910]",
          "flex flex-col shadow-2xl",
          "animate-in slide-in-from-right duration-200",
        )}
        role="dialog"
        aria-modal="true"
        aria-label={`Guide de la page : ${guide.titre}`}
      >
        {/* Header */}
        <div className="bg-brand text-white px-5 py-5 flex items-start justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-section opacity-85">
              Guide de la page
            </div>
            <div className="text-[18px] font-bold tracking-[-0.02em] mt-0.5">
              {guide.titre}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white p-1 -mr-1 rounded hover:bg-white/15 transition-colors"
            aria-label="Fermer le guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body scroll */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {/* ① Objectif */}
          <Section num={1} title="Objectif de la page">
            <p className="text-[13px] leading-[1.55] text-text-primary">{guide.objectif}</p>
          </Section>

          {/* ② Termes clés */}
          <Section num={2} title="Termes clés">
            <div className="space-y-2.5">
              {guide.termes.map((t, i) => (
                <div key={i} className="flex gap-2.5 items-start">
                  <span className="flex-shrink-0 inline-block bg-brand-surface text-brand px-2 py-0.5 rounded font-mono text-[11.5px] font-bold whitespace-nowrap">
                    {t.tag}
                  </span>
                  <span className="text-[12.5px] leading-[1.5] text-text-primary">
                    {t.def}
                  </span>
                </div>
              ))}
            </div>
          </Section>

          {/* ③ Quand agir */}
          <Section num={3} title="Quand agir" icon={<AlertTriangle className="w-3 h-3" />}>
            <div className="space-y-2">
              {guide.quandAgir.map((a, i) => (
                <div
                  key={i}
                  className="bg-warning/10 border-l-[3px] border-warning rounded-md py-2 px-3"
                >
                  <div className="text-[12.5px] font-bold text-text-primary">{a.trigger}</div>
                  <div className="text-[12.5px] text-text-primary mt-0.5">→ {a.action}</div>
                </div>
              ))}
            </div>
          </Section>
        </div>

        {/* Footer */}
        <div className="border-t border-border px-5 py-3 flex items-center gap-2 text-[12px] text-text-muted">
          <MessageSquare className="w-3.5 h-3.5" />
          <a
            href="mailto:venet.n@gmail.com?subject=Feedback%20Super%20U%20-%20Guide%20de%20la%20page"
            className="hover:text-brand hover:underline"
          >
            Signaler un problème sur cette page
          </a>
        </div>
      </aside>
    </>
  );
}

function Section({
  num,
  title,
  children,
  icon,
}: {
  num: number;
  title: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <section className="mb-6 last:mb-0">
      <div className="flex items-center gap-2 mb-2.5">
        <span className="inline-flex items-center justify-center w-[18px] h-[18px] rounded-full bg-brand text-white text-[10px] font-bold">
          {num}
        </span>
        <span className="text-[10.5px] font-bold uppercase tracking-label text-text-muted inline-flex items-center gap-1.5">
          {icon}
          {title}
        </span>
      </div>
      {children}
    </section>
  );
}

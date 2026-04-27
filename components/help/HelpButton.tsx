"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { KpiDef } from "@/lib/help/types";
import { cn } from "@/lib/utils";

/**
 * Bouton "?" qui ouvre un popover contextuel au clic (pas au hover).
 * Placement intelligent : essaye dessous d'abord, puis au-dessus, puis cap
 * la hauteur avec scroll interne. Le caret pointe toujours vers le bouton,
 * y compris quand le popover a été clampé horizontalement à un bord.
 *
 * Le composant est isolé "use client" : il peut être placé dans n'importe
 * quel server component (KpiCard, en-tête de colonne, etc.) sans rendre
 * le parent client — la donnée KpiDef est sérialisable.
 *
 * Voir aussi : nextjs-app/docs/guide-aide-contextuelle.md
 */
interface HelpButtonProps {
  /** Définition typée importée depuis `lib/help/<page>.ts`. */
  def: KpiDef;
  /** Optionnel : taille du bouton. "sm" (14px) pour les en-têtes de colonne, "md" (16px) défaut. */
  size?: "sm" | "md";
  /** Optionnel : classes additionnelles sur le bouton. */
  className?: string;
}

export default function HelpButton({ def, size = "md", className }: HelpButtonProps) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  // ── Positionnement intelligent du popover ─────────────────────────────────
  function position() {
    const btn = btnRef.current;
    const pop = popRef.current;
    if (!btn || !pop) return;

    const margin = 8;
    const gap = 10;

    // Reset avant mesure
    pop.style.maxHeight = "";
    const inner = pop.querySelector<HTMLDivElement>(".help-tooltip-inner");
    if (inner) inner.style.maxHeight = "";
    pop.style.left = "0px";
    pop.style.top = "0px";

    const r = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const tw = pop.offsetWidth;
    let th = pop.offsetHeight;

    const spaceBelow = vh - r.bottom - margin - gap;
    const spaceAbove = r.top - margin - gap;

    let placement: "below" | "above";
    let top: number;

    if (th <= spaceBelow) {
      placement = "below";
      top = r.bottom + gap;
    } else if (th <= spaceAbove) {
      placement = "above";
      top = r.top - th - gap;
    } else {
      // Aucun côté ne rentre → on cap la hauteur de l'inner et on laisse scroller
      const padding = 32; // 16px haut + 16px bas
      if (spaceBelow >= spaceAbove) {
        placement = "below";
        const maxH = Math.max(120, spaceBelow);
        if (inner) inner.style.maxHeight = maxH - padding + "px";
        th = pop.offsetHeight;
        top = r.bottom + gap;
      } else {
        placement = "above";
        const maxH = Math.max(120, spaceAbove);
        if (inner) inner.style.maxHeight = maxH - padding + "px";
        th = pop.offsetHeight;
        top = r.top - th - gap;
      }
    }

    let left = r.left;
    left = Math.min(left, vw - tw - margin);
    left = Math.max(margin, left);

    // Caret : suit la position du bouton même après clamping horizontal
    const btnCenterX = r.left + r.width / 2;
    let caretX = btnCenterX - left - 7;
    caretX = Math.max(12, Math.min(tw - 19, caretX));
    pop.style.setProperty("--caret-x", caretX + "px");

    pop.style.left = left + "px";
    pop.style.top = Math.max(margin, top) + "px";
    pop.dataset.placement = placement;
  }

  // ── Gestion ouverture / fermeture / scroll / resize ───────────────────────
  useEffect(() => {
    if (!open) return;
    // Position après mount
    const raf = requestAnimationFrame(position);

    function onDocClick(e: MouseEvent) {
      const t = e.target as Node;
      if (popRef.current?.contains(t)) return;
      if (btnRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onScroll(e: Event) {
      // On ferme uniquement si le scroll vient d'en dehors du popover
      // (sinon impossible de scroller à l'intérieur quand le contenu est tronqué).
      if (popRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    }
    function onResize() {
      setOpen(false);
    }

    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const sizeCls =
    size === "sm" ? "w-3.5 h-3.5 text-[9px]" : "w-4 h-4 text-[10px]";

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-label={`Aide : ${def.title}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={cn(
          "inline-flex items-center justify-center rounded-full font-bold leading-none align-middle ml-1.5 cursor-pointer transition-colors",
          // Reset des héritages potentiels (col-headers en uppercase + tracking)
          "normal-case tracking-normal",
          sizeCls,
          open
            ? "bg-brand text-white"
            : "bg-background text-text-dim hover:bg-border hover:text-text-muted",
          className,
        )}
      >
        ?
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(<HelpTooltip ref={popRef} def={def} />, document.body)
        : null}
    </>
  );
}

// ── Tooltip (avec forwardRef pour le positionnement) ────────────────────────
const HelpTooltip = ({
  ref,
  def,
}: {
  ref: React.RefObject<HTMLDivElement | null>;
  def: KpiDef;
}) => {
  return (
    <div
      ref={ref}
      role="tooltip"
      data-placement="below"
      className={cn(
        "fixed z-[1000] w-[340px] max-w-[calc(100vw-16px)]",
        "bg-surface border border-border rounded-xl shadow-2xl",
        "p-4 px-[18px]",
        "animate-in fade-in slide-in-from-top-1 duration-150",
        // Caret
        "before:content-[''] before:absolute before:w-0 before:h-0 before:border-l-[7px] before:border-r-[7px] before:border-l-transparent before:border-r-transparent",
        "after:content-[''] after:absolute after:w-0 after:h-0 after:border-l-[7px] after:border-r-[7px] after:border-l-transparent after:border-r-transparent",
        // Below : caret au-dessus
        "data-[placement=below]:before:-top-[7px] data-[placement=below]:before:border-b-[7px] data-[placement=below]:before:border-b-border",
        "data-[placement=below]:after:-top-[6px] data-[placement=below]:after:border-b-[7px] data-[placement=below]:after:border-b-surface",
        // Above : caret en dessous
        "data-[placement=above]:before:-bottom-[7px] data-[placement=above]:before:border-t-[7px] data-[placement=above]:before:border-t-border",
        "data-[placement=above]:after:-bottom-[6px] data-[placement=above]:after:border-t-[7px] data-[placement=above]:after:border-t-surface",
      )}
      style={{
        // Position du caret (X) relative à l'origine du tooltip — set en JS
        // Tailwind n'a pas de classe "before:left-[var(--caret-x)]" propre,
        // donc on applique via style inline sur ::before via CSS variable.
      }}
    >
      <style>{`
        [data-placement="below"]::before, [data-placement="below"]::after,
        [data-placement="above"]::before, [data-placement="above"]::after {
          left: var(--caret-x, 20px);
        }
      `}</style>

      <div className="help-tooltip-inner overflow-auto">
        <h3 className="text-[13.5px] font-bold tracking-[-0.01em] mb-2.5 text-text-primary">
          {def.title}
        </h3>

        <Section label="Définition">
          <p className="text-[12.5px] leading-[1.5] text-text-primary">{def.definition}</p>
        </Section>

        <Section label="Calcul">
          <pre className="bg-background rounded-md py-2 px-2.5 font-mono text-[12px] leading-[1.55] text-text-primary whitespace-pre-wrap">
            {def.formula}
          </pre>
        </Section>

        <Section label="Exemple">
          <p className="text-[12.5px] leading-[1.5] text-text-primary">{def.example}</p>
        </Section>

        <Section label="À retenir" last>
          <div className="bg-brand-surface border-l-[3px] border-brand rounded-md py-2 px-2.5 text-[12.5px] leading-[1.5] text-text-primary">
            {def.retenir}
          </div>
        </Section>
      </div>
    </div>
  );
};

function Section({
  label,
  children,
  last = false,
}: {
  label: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div className={last ? "" : "mb-3"}>
      <div className="text-[9.5px] font-bold uppercase tracking-label text-text-dim mb-1">
        {label}
      </div>
      {children}
    </div>
  );
}

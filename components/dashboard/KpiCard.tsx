import Link from "next/link";
import { TrendingDown, TrendingUp, ClipboardCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import HelpButton from "@/components/help/HelpButton";
import type { KpiDef } from "@/lib/help/types";

type Variant = "danger" | "success" | "brand" | "info" | "warning";

interface KpiCardProps {
  variant: Variant;
  label: string;
  count: number;
  /** Tag label + lien (optionnel — si absent, pas de tag et pas de lien) */
  destLabel?: string;
  destHref?: string;
  /** Icone custom (override le defaut du variant) */
  icon?: React.ElementType;
  /** Sous-texte optionnel sous le compteur */
  subtitle?: string;
  /** onClick au lieu de lien */
  onClick?: () => void;
  className?: string;
  /** Définition pour le tooltip "?" à côté du label (aide contextuelle). */
  helpDef?: KpiDef;
}

const CONFIG: Record<Variant, {
  Icon: React.ElementType;
  borderClass: string;
  numClass: string;
  iconBgClass: string;
  iconColorClass: string;
  tagBgClass: string;
  tagColorClass: string;
}> = {
  danger: {
    Icon: TrendingDown,
    borderClass: "before:bg-danger",
    numClass: "text-danger",
    iconBgClass: "bg-danger/10",
    iconColorClass: "text-danger",
    tagBgClass: "bg-danger/8",
    tagColorClass: "text-danger",
  },
  success: {
    Icon: TrendingUp,
    iconBgClass: "bg-success/10",
    iconColorClass: "text-success",
    numClass: "text-success",
    borderClass: "before:bg-success",
    tagBgClass: "bg-success/8",
    tagColorClass: "text-success",
  },
  brand: {
    Icon: ClipboardCheck,
    iconBgClass: "bg-brand/10",
    iconColorClass: "text-brand",
    numClass: "text-brand",
    borderClass: "before:bg-brand",
    tagBgClass: "bg-brand/8",
    tagColorClass: "text-brand",
  },
  info: {
    Icon: TrendingDown,
    iconBgClass: "bg-info/10",
    iconColorClass: "text-info",
    numClass: "text-info",
    borderClass: "before:bg-info",
    tagBgClass: "bg-info/8",
    tagColorClass: "text-info",
  },
  warning: {
    Icon: TrendingUp,
    iconBgClass: "bg-warning/10",
    iconColorClass: "text-warning",
    numClass: "text-warning",
    borderClass: "before:bg-warning",
    tagBgClass: "bg-warning/8",
    tagColorClass: "text-warning",
  },
};

export default function KpiCard({
  variant,
  label,
  count,
  destLabel,
  destHref,
  icon,
  subtitle,
  onClick,
  className,
  helpDef,
}: KpiCardProps) {
  const cfg = CONFIG[variant];
  const isZero = count === 0;
  const IconComponent = icon ?? cfg.Icon;

  const content = (
    <>
      {/* Top row: label + optional tag */}
      <div className="flex items-center justify-between mb-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-label text-text-muted inline-flex items-center">
          {label}
          {helpDef && <HelpButton def={helpDef} />}
        </span>
        {destLabel && (
          <span
            className={cn(
              "inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full",
              cfg.tagBgClass,
              cfg.tagColorClass
            )}
          >
            {destLabel}
            <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </span>
        )}
      </div>

      {/* Number + icon */}
      <div className="flex items-end justify-between">
        <div>
          <span
            className={cn(
              "text-[48px] font-bold leading-none tracking-[-0.04em] tabular-nums",
              isZero ? "text-text-dim" : cfg.numClass
            )}
          >
            {count}
          </span>
          {subtitle && (
            <div className="text-[11px] text-text-dim mt-1.5">{subtitle}</div>
          )}
        </div>
        <div className={cn("w-9 h-9 rounded-[10px] flex items-center justify-center mb-1", cfg.iconBgClass)}>
          <IconComponent className={cn("w-[18px] h-[18px]", cfg.iconColorClass)} />
        </div>
      </div>
    </>
  );

  const baseClasses = cn(
    // Card base
    "relative flex flex-col bg-surface rounded-xl border border-border",
    "px-[22px] py-5 pl-[26px]",
    "shadow-sm hover:shadow-md hover:-translate-y-px transition-all duration-150",
    // Left accent bar
    "before:absolute before:inset-y-0 before:left-0 before:w-1 before:rounded-l-xl",
    cfg.borderClass,
    className
  );

  // Rendu en lien si destHref, sinon en bouton/div
  if (destHref) {
    return (
      <Link href={destHref} className={baseClasses}>
        {content}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button onClick={onClick} className={cn(baseClasses, "text-left cursor-pointer")}>
        {content}
      </button>
    );
  }

  return <div className={baseClasses}>{content}</div>;
}

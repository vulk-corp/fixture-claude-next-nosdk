"use client";

import { cn } from "@/lib/utils";

type ChipVariant = "brand" | "danger" | "success" | "info" | "warning";

const ACTIVE_STYLES: Record<ChipVariant, string> = {
  brand:   "bg-brand text-white border-brand",
  danger:  "bg-danger text-white border-danger",
  success: "bg-success text-white border-success",
  info:    "bg-info text-white border-info",
  warning: "bg-warning text-white border-warning",
};

interface ChipProps {
  active: boolean;
  variant?: ChipVariant;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}

export default function Chip({
  active,
  variant = "brand",
  onClick,
  children,
  className,
}: ChipProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "px-2.5 py-1 rounded-[7px] border text-[11.5px] font-medium whitespace-nowrap transition-all flex-shrink-0",
        active
          ? ACTIVE_STYLES[variant]
          : "bg-surface border-border text-text-dim hover:border-gray-300 hover:text-text-muted",
        className
      )}
    >
      {children}
    </button>
  );
}

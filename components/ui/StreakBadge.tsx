import { Flame } from "lucide-react";
import { cn } from "@/lib/utils";

type Polarity = "negative" | "positive" | "neutral";

const STYLES: Record<string, string> = {
  "negative-high":  "text-danger bg-danger-light",
  "negative-mid":   "text-warning bg-signal-long-light",
  "positive-high":  "text-success bg-success-light",
  "positive-mid":   "text-success bg-success-light",
  "neutral":        "text-text-muted bg-gray-100",
};

function getStyleKey(
  polarity: Polarity,
  streak: number,
  streakOrange: number,
  streakRouge: number
): string {
  if (polarity === "neutral") return "neutral";
  if (streak >= streakRouge) return `${polarity}-high`;
  if (streak >= streakOrange) return `${polarity}-mid`;
  return "neutral";
}

interface StreakBadgeProps {
  streak: number;
  polarity?: Polarity;
  showFlame?: boolean;
  className?: string;
  /** Seuil pour le badge orange (défaut : 2) */
  streakOrange?: number;
  /** Seuil pour le badge rouge (défaut : 4) */
  streakRouge?: number;
}

export default function StreakBadge({
  streak,
  polarity = "negative",
  showFlame = false,
  className,
  streakOrange = 2,
  streakRouge = 4,
}: StreakBadgeProps) {
  const styleKey = getStyleKey(polarity, streak, streakOrange, streakRouge);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums",
        STYLES[styleKey],
        className
      )}
    >
      {showFlame && streak >= streakRouge && <Flame className="w-3 h-3" />}
      {streak} sem.
    </span>
  );
}

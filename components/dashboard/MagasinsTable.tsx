import Link from "next/link";
import { Bookmark, TrendingDown, ChevronRight } from "lucide-react";
import type { MagasinEntry, Quadrant } from "@/lib/data/types";
import { fmtK } from "@/lib/data/calculations";
import StreakBadge from "@/components/ui/StreakBadge";
import { cn } from "@/lib/utils";
import HelpButton from "@/components/help/HelpButton";
import { DASHBOARD_KPIS, type DashboardKpiKey } from "@/lib/help/dashboard";

export interface MagasinActivity {
  suivis: number;
  court: number;
  long: number;
}

interface MagasinsTableProps {
  stores: MagasinEntry[];
  semaine: number;
  activityByMagasin?: Record<string, MagasinActivity>;
}

// ─── Config par statut quadrant ───────────────────────────────────────────────
const STATUT_CFG: Record<Quadrant, {
  label: string;
  borderClass: string;
  badgeBg: string;
  badgeText: string;
  polarity: "positive" | "neutral" | "negative";
}> = {
  q1: {
    label: "En forme",
    borderClass: "before:bg-success",
    badgeBg: "bg-success-light",
    badgeText: "text-success",
    polarity: "positive",
  },
  q2: {
    label: "À surveiller",
    borderClass: "before:bg-info",
    badgeBg: "bg-info-light",
    badgeText: "text-info",
    polarity: "neutral",
  },
  q3: {
    label: "À accompagner",
    borderClass: "before:bg-warning",
    badgeBg: "bg-signal-long-light",
    badgeText: "text-warning",
    polarity: "negative",
  },
  q4: {
    label: "À redresser",
    borderClass: "before:bg-danger",
    badgeBg: "bg-danger-light",
    badgeText: "text-danger",
    polarity: "negative",
  },
};

const GRID = "minmax(150px, 1fr) 120px 120px 110px 130px 80px 150px 40px";

// ─── Compteur "Activité" (Suivi / Courte / Longue) ───────────────────────────
function ActivityCounters({ activity }: { activity: MagasinActivity }) {
  const { suivis, court, long } = activity;
  return (
    <div className="flex items-center gap-2.5 text-[12px] font-semibold tabular-nums">
      <span
        className={cn("inline-flex items-center gap-1", suivis > 0 ? "text-info" : "text-text-dim")}
        title={`${suivis} suivi${suivis > 1 ? "s" : ""} actif${suivis > 1 ? "s" : ""}`}
      >
        <Bookmark className="w-3 h-3" />
        {suivis}
      </span>
      <span
        className={cn("inline-flex items-center gap-1", court > 0 ? "text-info" : "text-text-dim")}
        title={`${court} tendance${court > 1 ? "s" : ""} courte${court > 1 ? "s" : ""}`}
      >
        <TrendingDown className="w-3 h-3" />
        {court}
      </span>
      <span
        className={cn("inline-flex items-center gap-1", long > 0 ? "text-warning" : "text-text-dim")}
        title={`${long} tendance${long > 1 ? "s" : ""} longue${long > 1 ? "s" : ""}`}
      >
        <TrendingDown className="w-3 h-3" />
        {long}
      </span>
    </div>
  );
}

// ─── Table row ────────────────────────────────────────────────────────────────
function StoreRow({
  store,
  activity,
  semaine,
}: {
  store: MagasinEntry;
  activity: MagasinActivity;
  semaine: number;
}) {
  const cfg = STATUT_CFG[store.statut];
  const deltaEuros = store.ca2026 - store.ca2025;
  const isPosEvol = deltaEuros >= 0;
  const isPosDelta = store.delta >= 0;

  const href = `/tendances?semaine=${semaine}&magasin=${encodeURIComponent(store.magasin)}`;

  return (
    <Link
      href={href}
      className={cn(
        "grid items-center",
        "border-b border-border last:border-b-0",
        "hover:bg-background/50 transition-colors",
        "relative before:absolute before:inset-y-0 before:left-0 before:w-1",
        cfg.borderClass
      )}
      style={{ gridTemplateColumns: GRID, padding: "13px 24px" }}
    >
      {/* Magasin */}
      <div className="pr-3 min-w-0">
        <div className="text-[13px] font-semibold text-text-primary break-words leading-snug">
          {store.magasin}
        </div>
      </div>

      {/* CA semaine */}
      <div className="text-[13px] tabular-nums text-text-primary">
        {fmtK(store.ca2026)}
      </div>

      {/* vs A-1 */}
      <div className={cn("text-[13px] font-bold tabular-nums", isPosEvol ? "text-success" : "text-danger")}>
        {isPosEvol ? "+" : ""}{fmtK(deltaEuros)}
      </div>

      {/* vs Groupe (pts) */}
      <div className={cn("text-[13px] font-bold tabular-nums", isPosDelta ? "text-success" : "text-danger")}>
        {isPosDelta ? "+" : ""}{(store.delta * 100).toFixed(1)} pts
      </div>

      {/* Statut badge */}
      <div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-2 py-0.5",
            "text-[11px] font-bold",
            cfg.badgeBg,
            cfg.badgeText
          )}
        >
          {store.statut === "q1" && (
            <svg className="w-2 h-2" fill="currentColor" viewBox="0 0 24 24">
              <path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="3" fill="none" />
            </svg>
          )}
          {cfg.label}
        </span>
      </div>

      {/* Durée */}
      <div>
        <StreakBadge streak={store.streak} polarity={cfg.polarity} showFlame />
      </div>

      {/* Activité */}
      <div>
        <ActivityCounters activity={activity} />
      </div>

      {/* Chevron (indicateur de cliquabilité) */}
      <div className="flex justify-end text-text-dim">
        <ChevronRight className="w-4 h-4" />
      </div>
    </Link>
  );
}

// ─── Table header ─────────────────────────────────────────────────────────────
const HEADERS: Array<{ label: string; helpKey?: DashboardKpiKey }> = [
  { label: "Magasin" },
  { label: "CA sem.",  helpKey: "colCaSem" },
  { label: "vs A-1",   helpKey: "colVsA1" },
  { label: "vs Groupe", helpKey: "colVsGroupe" },
  { label: "Statut",   helpKey: "colStatut" },
  { label: "Durée",    helpKey: "colDuree" },
  { label: "Activité", helpKey: "colActivite" },
  { label: "" },
];

function TableHead() {
  return (
    <div
      className="grid bg-background-alt border-b border-border"
      style={{ gridTemplateColumns: GRID, padding: "9px 24px" }}
    >
      {HEADERS.map((h, i) => (
        <div
          key={h.label || `col-${i}`}
          className="text-[10.5px] font-semibold uppercase tracking-label text-text-dim truncate inline-flex items-center"
        >
          {h.label}
          {h.helpKey && <HelpButton def={DASHBOARD_KPIS[h.helpKey]} size="sm" />}
        </div>
      ))}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function MagasinsTable({
  stores,
  semaine,
  activityByMagasin = {},
}: MagasinsTableProps) {
  if (stores.length === 0) {
    return (
      <div className="bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
        <div className="p-10 text-center text-text-muted text-sm">
          Aucune donnée disponible pour cette semaine.
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
      <TableHead />

      {stores.map((store) => (
        <StoreRow
          key={store.magasin}
          store={store}
          activity={activityByMagasin[store.magasin] ?? { suivis: 0, court: 0, long: 0 }}
          semaine={semaine}
        />
      ))}
    </div>
  );
}

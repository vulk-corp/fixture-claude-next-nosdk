import { Clock } from "lucide-react";
import type { SparkBar } from "@/lib/data/types";
import { fmtK, fmtPct } from "@/lib/data/calculations";
import { cn } from "@/lib/utils";
import HelpButton from "@/components/help/HelpButton";
import { DASHBOARD_KPIS } from "@/lib/help/dashboard";

interface CaGroupementProps {
  semaine: number;
  ca2026: number;
  ca2025: number;
  evolGrp: number;
  sparkline: SparkBar[];
}

export default function CaGroupement({ semaine, ca2026, ca2025, evolGrp, sparkline }: CaGroupementProps) {
  const delta = ca2026 - ca2025;
  const isPos = delta >= 0;
  const currentWeek = semaine;

  return (
    <div className="bg-surface border border-border rounded-xl px-6 py-4 flex items-center gap-7 flex-wrap shadow-sm">

      {/* CA principal */}
      <div className="flex flex-col gap-0.5">
        <span className="text-[11px] font-semibold uppercase tracking-label text-text-dim inline-flex items-center">
          CA Groupement S{semaine}
          <HelpButton def={DASHBOARD_KPIS.caGroupement} />
        </span>
        <span className="text-[30px] font-bold tracking-[-0.03em] tabular-nums text-text-primary">
          {fmtK(ca2026)}
        </span>
      </div>

      {/* Divider */}
      <div className="w-px h-11 bg-border flex-shrink-0" />

      {/* Delta block */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-label text-text-dim">
          <Clock className="w-3 h-3" />
          vs meme semaine A-1
          <HelpButton def={DASHBOARD_KPIS.deltaA1} />
        </div>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 text-[14px] font-bold tabular-nums px-2.5 py-0.5 rounded-full",
              isPos ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
            )}
          >
            {isPos ? (
              <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <polyline points="18 15 12 9 6 15" />
              </svg>
            ) : (
              <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            )}
            {isPos ? "+" : ""}{fmtK(delta)}
          </span>

          <span
            className={cn(
              "inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-0.5 rounded-full",
              isPos ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
            )}
          >
            {isPos ? (
              <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <polyline points="18 15 12 9 6 15" />
              </svg>
            ) : (
              <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            )}
            {fmtPct(evolGrp)}
          </span>
        </div>

      </div>

      {/* Sparkline */}
      <div className="ml-auto flex flex-col items-end gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-label text-text-dim self-start inline-flex items-center">
          Evolution vs A-1
          <HelpButton def={DASHBOARD_KPIS.sparkline} />
        </span>
        <div className="flex items-end gap-1.5 h-16">
          {sparkline.map((bar) => {
            const isCurrent = bar.semaine === currentWeek;
            const minH = 4;
            const maxH = 52;
            const barH = Math.max(minH, Math.round((bar.heightPct / 100) * maxH));
            return (
              <div key={bar.semaine} className="flex flex-col items-center gap-0.5">
                <div
                  style={{ height: barH }}
                  className={cn(
                    "w-3.5 rounded-t-sm",
                    bar.sign === "pos" ? "bg-success" : "bg-danger",
                    isCurrent && "outline outline-2 outline-offset-1 outline-brand"
                  )}
                />
                <span
                  className={cn(
                    "text-[9px] font-medium",
                    isCurrent ? "text-brand font-bold" : "text-text-dim"
                  )}
                >
                  S{bar.semaine}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

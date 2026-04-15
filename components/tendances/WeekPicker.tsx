"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface WeekPickerProps {
  weeks: number[];
  selectedWeek: number;
  dateRange: string;
  basePath?: string; // default: '/tendances'
}

export default function TendancesWeekPicker({ weeks, selectedWeek, dateRange, basePath = '/tendances' }: WeekPickerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const currentIdx = weeks.indexOf(selectedWeek);
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx < weeks.length - 1;

  function navigate(week: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("semaine", String(week));
    router.push(`${basePath}?${params.toString()}`);
  }

  return (
    <div className="flex items-center border border-border rounded-[9px] bg-surface overflow-hidden shadow-sm">
      <button
        onClick={() => hasPrev && navigate(weeks[currentIdx - 1])}
        disabled={!hasPrev}
        className="px-3 py-2 text-text-dim hover:bg-background hover:text-text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="Semaine précédente"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <div className="px-4 py-2 border-l border-r border-border text-center min-w-[210px]">
        <div className="text-[13px] font-bold text-text-primary leading-tight">
          Semaine {selectedWeek}
        </div>
        <div className="text-[11px] text-text-dim mt-0.5">{dateRange}</div>
      </div>
      <button
        onClick={() => hasNext && navigate(weeks[currentIdx + 1])}
        disabled={!hasNext}
        className="px-3 py-2 text-text-dim hover:bg-background hover:text-text-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="Semaine suivante"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}

"use client";

import { CalendarDays, Film, CheckCircle2, AlertTriangle } from "lucide-react";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";

interface ScheduleKpiStripProps {
  shootsCount: number;
  videosCount: number;
  confirmedCount: number;
  overlapsCount: number;
}

export default function ScheduleKpiStrip({
  shootsCount,
  videosCount,
  confirmedCount,
  overlapsCount,
}: ScheduleKpiStripProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {/* 1. Shoots This Week */}
      <div className="rounded-2xl bg-bg-surface border border-border-subtle p-4 sm:p-5 shadow-sm hover:border-[#8CC63F]/50 transition-colors">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Shoots This Week
          </span>
          <div className="w-9 h-9 rounded-xl bg-[#0B3B24]/10 dark:bg-[#8CC63F]/15 text-[#0B3B24] dark:text-[#8CC63F] flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            <AnimatedCounter value={shootsCount} />
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            scheduled
          </span>
        </div>
      </div>

      {/* 2. Planned Videos / Deliverables */}
      <div className="rounded-2xl bg-bg-surface border border-border-subtle p-4 sm:p-5 shadow-sm hover:border-[#8CC63F]/50 transition-colors">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Planned Videos
          </span>
          <div className="w-9 h-9 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center shrink-0 shadow-sm">
            <Film className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            <AnimatedCounter value={videosCount} />
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            deliverables
          </span>
        </div>
      </div>

      {/* 3. Crew Confirmed */}
      <div className="rounded-2xl bg-bg-surface border border-border-subtle p-4 sm:p-5 shadow-sm hover:border-[#8CC63F]/50 transition-colors">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Crew Confirmed
          </span>
          <div className="w-9 h-9 rounded-xl bg-[#8CC63F]/15 text-[#0B3B24] dark:text-[#8CC63F] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            {confirmedCount} / {shootsCount}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            seen
          </span>
        </div>
      </div>

      {/* 4. Crew Schedule Overlaps */}
      <div
        className={`rounded-2xl bg-bg-surface border p-4 sm:p-5 shadow-sm transition-colors ${
          overlapsCount > 0
            ? "border-amber-500/50 bg-amber-500/5"
            : "border-border-subtle hover:border-[#8CC63F]/50"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Crew Overlaps
          </span>
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              overlapsCount > 0
                ? "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span
            className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${
              overlapsCount > 0
                ? "text-amber-600 dark:text-amber-400"
                : "text-text-primary"
            }`}
          >
            <AnimatedCounter value={overlapsCount} />
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
            {overlapsCount > 0 ? "double-booked" : "no conflicts"}
          </span>
        </div>
      </div>
    </div>
  );
}

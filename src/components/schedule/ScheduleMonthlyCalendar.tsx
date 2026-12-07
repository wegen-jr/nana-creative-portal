"use client";

import { Check, Plus, AlertTriangle } from "lucide-react";
import { ScheduleVideo } from "@/types/api.types";
import {
  TIME_SLOT_CONFIG,
  isShootCrewConfirmed,
  normalizeTimeSlot,
  toDateKey,
} from "@/utils/scheduleHelpers";
import { safeNumber } from "@/utils/apiHelpers";

interface ScheduleMonthlyCalendarProps {
  mode: "admin" | "crew";
  anchorDate: Date;
  monthGridDays: Date[];
  schedules: ScheduleVideo[];
  conflictingShootIds?: Set<string>;
  onSelectShoot: (shoot: ScheduleVideo) => void;
  onSelectDay?: (dateKey: string) => void;
}

const WEEKDAY_HEADERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function ScheduleMonthlyCalendar({
  mode,
  anchorDate,
  monthGridDays,
  schedules,
  conflictingShootIds,
  onSelectShoot,
  onSelectDay,
}: ScheduleMonthlyCalendarProps) {
  const todayKey = toDateKey(new Date());
  const activeMonth = anchorDate.getMonth();

  const shootsByDate = new Map<string, ScheduleVideo[]>();
  for (const shoot of schedules) {
    const key = toDateKey(shoot.date);
    if (!key) continue;
    const list = shootsByDate.get(key) || [];
    list.push(shoot);
    shootsByDate.set(key, list);
  }

  return (
    <div className="rounded-3xl bg-bg-surface border border-border-subtle shadow-sm overflow-hidden">
      <div className="w-full max-w-full overflow-x-auto">
        <div className="min-w-[680px] lg:min-w-0">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-border-subtle bg-bg-app/60">
            {WEEKDAY_HEADERS.map((label) => (
              <div
                key={label}
                className="py-3 px-3 text-center text-[11px] font-extrabold uppercase tracking-widest text-gray-500 dark:text-gray-400 border-r last:border-r-0 border-border-subtle"
              >
                {label}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7">
            {monthGridDays.map((day) => {
              const dateKey = toDateKey(day);
              const isCurrentMonth = day.getMonth() === activeMonth;
              const isToday = dateKey === todayKey;
              const dayShoots = shootsByDate.get(dateKey) || [];

              return (
                <div
                  key={dateKey}
                  onClick={() => {
                    if (mode === "admin" && onSelectDay) {
                      onSelectDay(dateKey);
                    }
                  }}
                  className={`group min-h-[110px] sm:min-h-[130px] p-2 border-r border-b border-border-subtle transition-colors flex flex-col gap-1.5 ${
                    mode === "admin" ? "cursor-pointer hover:bg-[#8CC63F]/[0.04]" : ""
                  } ${
                    !isCurrentMonth
                      ? "bg-bg-app/40 opacity-55"
                      : isToday
                      ? "bg-[#8CC63F]/[0.07]"
                      : ""
                  }`}
                >
                  {/* Day Number Header */}
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-extrabold ${
                        isToday
                          ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                          : "text-text-primary"
                      }`}
                    >
                      {day.getDate()}
                    </span>

                    {mode === "admin" && onSelectDay && (
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity w-6 h-6 rounded-lg bg-[#8CC63F]/20 text-[#0B3B24] dark:text-[#8CC63F] flex items-center justify-center">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  {/* Compact AM / PM Shoot Pills */}
                  <div className="space-y-1">
                    {dayShoots.map((shoot) => {
                      const slot = normalizeTimeSlot(shoot.timeSlot);
                      const slotShort = TIME_SLOT_CONFIG[slot].shortBadge;
                      const confirmed = isShootCrewConfirmed(shoot);
                      const hasOverlap =
                        conflictingShootIds?.has(String(shoot.id)) ?? false;

                      return (
                        <button
                          key={shoot.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectShoot(shoot);
                          }}
                          className={`w-full min-h-[28px] px-2 py-1 rounded-lg border text-left flex items-center justify-between gap-1 transition-all cursor-pointer ${
                            hasOverlap
                              ? "bg-amber-500/15 border-amber-500/50 text-amber-800 dark:text-amber-300"
                              : slot === "Morning"
                              ? "bg-[#0B3B24]/10 dark:bg-[#8CC63F]/15 border-[#8CC63F]/30 text-text-primary hover:border-[#8CC63F]"
                              : "bg-indigo-500/10 border-indigo-500/25 text-text-primary hover:border-indigo-400"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`shrink-0 px-1 py-0.2 rounded text-[9px] font-extrabold font-mono ${
                                slot === "Morning"
                                  ? "bg-[#0B3B24] text-[#8CC63F]"
                                  : "bg-indigo-600 text-white"
                              }`}
                            >
                              {slotShort}
                            </span>
                            <span className="text-[11px] font-bold truncate">
                              {shoot.clientName}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] font-mono font-bold text-gray-500 dark:text-gray-400">
                              {safeNumber(shoot.videoCount, 1)}v
                            </span>
                            {hasOverlap && (
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                            )}
                            {confirmed && (
                              <Check className="w-3 h-3 text-[#8CC63F] stroke-[3]" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

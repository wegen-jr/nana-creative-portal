"use client";

import {
  Check,
  Clock,
  MapPin,
  Plus,
  Sun,
  Sunset,
  AlertTriangle,
  Users,
} from "lucide-react";
import {
  ScheduleTimeSlot,
  ScheduleVideo,
  UserResponseDto,
} from "@/types/api.types";
import {
  TIME_SLOT_CONFIG,
  getStatusBadgeClasses,
  isShootCrewConfirmed,
  isUserAssignedToShoot,
  isUserConfirmedForShoot,
  normalizeScheduleStatus,
  normalizeTimeSlot,
  resolveCrewMembers,
  toDateKey,
} from "@/utils/scheduleHelpers";
import { safeNumber } from "@/utils/apiHelpers";

interface ScheduleWeeklyBoardProps {
  mode: "admin" | "crew";
  weekDays: Date[];
  schedules: ScheduleVideo[];
  usersMap: Record<string, UserResponseDto>;
  conflictingShootIds?: Set<string>;
  currentUser?: UserResponseDto | null;
  confirmingShootId?: string | number | null;
  onSelectShoot: (shoot: ScheduleVideo) => void;
  onAddShootAtSlot?: (dateKey: string, slot: ScheduleTimeSlot) => void;
  onQuickConfirm?: (shoot: ScheduleVideo) => void;
}

const SLOTS: ScheduleTimeSlot[] = ["Morning", "Afternoon"];

export default function ScheduleWeeklyBoard({
  mode,
  weekDays,
  schedules,
  usersMap,
  conflictingShootIds,
  currentUser,
  confirmingShootId,
  onSelectShoot,
  onAddShootAtSlot,
  onQuickConfirm,
}: ScheduleWeeklyBoardProps) {
  const todayKey = toDateKey(new Date());

  const getShootsForCell = (dateKey: string, slot: ScheduleTimeSlot) => {
    return schedules.filter(
      (s) =>
        toDateKey(s.date) === dateKey && normalizeTimeSlot(s.timeSlot) === slot
    );
  };

  const renderShootCard = (shoot: ScheduleVideo, slot: ScheduleTimeSlot) => {
    const slotMeta = TIME_SLOT_CONFIG[slot];
    const crew = resolveCrewMembers(shoot, usersMap);
    const confirmed = isShootCrewConfirmed(shoot);
    const userConfirmed = isUserConfirmedForShoot(shoot, currentUser);
    const userAssigned = isUserAssignedToShoot(shoot, currentUser);
    const hasOverlap = conflictingShootIds?.has(String(shoot.id)) ?? false;
    const status = normalizeScheduleStatus(shoot.status);
    const isConfirming =
      confirmingShootId !== null &&
      confirmingShootId !== undefined &&
      String(confirmingShootId) === String(shoot.id);

    return (
      <div
        key={shoot.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelectShoot(shoot)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectShoot(shoot);
          }
        }}
        className={`text-left rounded-2xl p-3 border transition-all cursor-pointer shadow-xs hover:shadow-md ${
          hasOverlap
            ? "border-amber-500/60 bg-amber-500/5 hover:border-amber-500"
            : mode === "crew" && userAssigned
            ? "border-[#8CC63F]/50 bg-[#8CC63F]/[0.06] hover:border-[#8CC63F]"
            : "border-border-subtle bg-bg-app/50 hover:border-[#8CC63F]/60 hover:bg-bg-surface"
        }`}
      >
        {/* Top Row: Client Name + Video Count Pill */}
        <div className="flex items-start justify-between gap-1.5">
          <h4 className="text-xs font-extrabold text-text-primary leading-snug line-clamp-2">
            {shoot.clientName}
          </h4>
          <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-[#0B3B24] text-[#8CC63F] text-[10px] font-extrabold font-mono">
            {safeNumber(shoot.videoCount, 1)}v
          </span>
        </div>

        {/* Exact Time (LT) + City */}
        <div className="mt-2 space-y-1 text-[11px] text-gray-600 dark:text-gray-300">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3 h-3 text-[#8CC63F] shrink-0" />
            <span className="font-mono font-semibold truncate">
              {shoot.exactTime || slotMeta.rangeLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3 h-3 text-[#8CC63F] shrink-0" />
            <span className="truncate">{shoot.city}</span>
          </div>
        </div>

        {/* Assigned Crew Badges */}
        {crew.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {crew.slice(0, 3).map((member) => (
              <span
                key={member.id}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-bg-surface border border-border-subtle text-[10px] font-semibold text-text-primary max-w-[100px] truncate"
                title={member.name}
              >
                {member.name.split(" ")[0]}
              </span>
            ))}
            {crew.length > 3 && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-bg-surface border border-border-subtle text-[10px] font-semibold text-gray-500">
                <Users className="w-2.5 h-2.5" />+{crew.length - 3}
              </span>
            )}
          </div>
        )}

        {/* Bottom Row: Status Badge + Confirmation Checkmark / Overlap */}
        <div className="mt-2.5 pt-2 border-t border-border-subtle/70 flex items-center justify-between gap-1.5">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border truncate ${getStatusBadgeClasses(
              status
            )}`}
          >
            {status}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            {hasOverlap && (
              <span
                title="Crew overlap detected in this slot"
                className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center"
              >
                <AlertTriangle className="w-3 h-3" />
              </span>
            )}
            {confirmed && (
              <span
                title="Crew confirmed"
                className="w-5 h-5 rounded-full bg-[#8CC63F] text-[#0B3B24] flex items-center justify-center shadow-xs"
              >
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            )}
          </div>
        </div>

        {/* Crew Quick-Confirm Action on Card */}
        {mode === "crew" && onQuickConfirm && (
          <div className="mt-2">
            {userConfirmed ? (
              <div className="w-full min-h-[36px] px-2.5 py-1 rounded-xl bg-[#8CC63F]/15 border border-[#8CC63F]/40 text-[#0B3B24] dark:text-[#8CC63F] text-[10px] font-bold flex items-center justify-center gap-1">
                <Check className="w-3 h-3 stroke-[3]" />
                <span>Confirmed &amp; Seen</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={isConfirming}
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickConfirm(shoot);
                }}
                className="w-full min-h-[40px] px-2.5 py-1 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] text-[10px] font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3 h-3" />
                <span>
                  {isConfirming ? "Confirming..." : "Confirm / Seen"}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Mobile Day-by-Day Stacked View (< 768px) */}
      <div className="md:hidden space-y-3">
        {weekDays.map((day) => {
          const dateKey = toDateKey(day);
          const isToday = dateKey === todayKey;
          const dayTitle = day.toLocaleDateString("en-US", {
            weekday: "long",
            month: "short",
            day: "numeric",
          });

          return (
            <div
              key={`mobile-${dateKey}`}
              className={`rounded-2xl bg-bg-surface border overflow-hidden shadow-xs ${
                isToday ? "border-[#8CC63F]" : "border-border-subtle"
              }`}
            >
              <div
                className={`px-4 py-3 border-b border-border-subtle flex items-center justify-between ${
                  isToday ? "bg-[#8CC63F]/10" : "bg-bg-app/60"
                }`}
              >
                <span className="text-xs font-extrabold text-text-primary">
                  {dayTitle}
                </span>
                {isToday && (
                  <span className="px-2 py-0.5 rounded-full bg-[#0B3B24] text-[#8CC63F] text-[10px] font-extrabold uppercase">
                    Today
                  </span>
                )}
              </div>

              <div className="divide-y divide-border-subtle">
                {SLOTS.map((slot) => {
                  const slotMeta = TIME_SLOT_CONFIG[slot];
                  const SlotIcon = slot === "Morning" ? Sun : Sunset;
                  const cellShoots = getShootsForCell(dateKey, slot);

                  return (
                    <div key={`mobile-${dateKey}-${slot}`} className="p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <SlotIcon className="w-3.5 h-3.5 text-[#8CC63F]" />
                          <span className="text-xs font-bold text-text-primary">
                            {slotMeta.label}
                          </span>
                          <span className="text-[11px] font-mono text-gray-500 dark:text-gray-400">
                            {slotMeta.rangeLabel}
                          </span>
                        </div>

                        {mode === "admin" && onAddShootAtSlot && (
                          <button
                            type="button"
                            onClick={() => onAddShootAtSlot(dateKey, slot)}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg border border-dashed border-border-subtle hover:border-[#8CC63F] text-[11px] font-bold text-[#0B3B24] dark:text-[#8CC63F] flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>

                      {cellShoots.length > 0 ? (
                        <div className="space-y-2">
                          {cellShoots.map((shoot) =>
                            renderShootCard(shoot, slot)
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-gray-400 italic">
                          No shoots scheduled
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tablet & Desktop 7-Day Weekly Board (>= 768px) */}
      <div className="hidden md:block rounded-3xl bg-bg-surface border border-border-subtle shadow-sm overflow-hidden">
        <div className="w-full max-w-full overflow-x-auto">
          <div className="min-w-[880px] xl:min-w-0">
            {/* Header Row: Time Slot + 7 Days (Mon - Sun) */}
            <div className="grid grid-cols-[120px_repeat(7,minmax(108px,1fr))] xl:grid-cols-[120px_repeat(7,minmax(0,1fr))] border-b border-border-subtle bg-bg-app/60">
              <div className="sticky left-0 z-20 bg-bg-app/95 backdrop-blur-sm border-r border-border-subtle px-3.5 py-3.5 flex items-center">
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-gray-500 dark:text-gray-400">
                  Time Slot
                </span>
              </div>

              {weekDays.map((day) => {
                const dateKey = toDateKey(day);
                const isToday = dateKey === todayKey;
                const weekday = day.toLocaleDateString("en-US", {
                  weekday: "short",
                });
                const dayNum = day.getDate();
                const monthShort = day.toLocaleDateString("en-US", {
                  month: "short",
                });

                return (
                  <div
                    key={dateKey}
                    className={`px-2.5 py-3 border-r last:border-r-0 border-border-subtle text-center transition-colors ${
                      isToday ? "bg-[#8CC63F]/10" : ""
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          isToday
                            ? "text-[#0B3B24] dark:text-[#8CC63F]"
                            : "text-gray-500 dark:text-gray-400"
                        }`}
                      >
                        {weekday}
                      </span>
                      {isToday && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#8CC63F]" />
                      )}
                    </div>
                    <div
                      className={`mt-0.5 text-sm font-extrabold ${
                        isToday
                          ? "text-[#0B3B24] dark:text-[#8CC63F]"
                          : "text-text-primary"
                      }`}
                    >
                      {monthShort} {dayNum}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Slot Rows: Morning & Afternoon */}
            {SLOTS.map((slot) => {
              const slotMeta = TIME_SLOT_CONFIG[slot];
              const SlotIcon = slot === "Morning" ? Sun : Sunset;

              return (
                <div
                  key={slot}
                  className="grid grid-cols-[120px_repeat(7,minmax(108px,1fr))] xl:grid-cols-[120px_repeat(7,minmax(0,1fr))] border-b last:border-b-0 border-border-subtle"
                >
                  {/* Sticky Left Time Slot Column */}
                  <div className="sticky left-0 z-10 bg-bg-surface/95 backdrop-blur-sm border-r border-border-subtle p-3.5 flex flex-col justify-start gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          slot === "Morning"
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
                        }`}
                      >
                        <SlotIcon className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-extrabold text-text-primary">
                        {slotMeta.label}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono font-semibold text-gray-500 dark:text-gray-400">
                      {slotMeta.rangeLabel}
                    </span>
                  </div>

                  {/* 7 Day Cells */}
                  {weekDays.map((day) => {
                    const dateKey = toDateKey(day);
                    const isToday = dateKey === todayKey;
                    const cellShoots = getShootsForCell(dateKey, slot);

                    return (
                      <div
                        key={`${dateKey}-${slot}`}
                        className={`group relative min-h-[150px] p-2 border-r last:border-r-0 border-border-subtle flex flex-col gap-2 transition-colors ${
                          isToday ? "bg-[#8CC63F]/[0.03]" : ""
                        }`}
                      >
                        {cellShoots.map((shoot) =>
                          renderShootCard(shoot, slot)
                        )}

                        {/* Admin Empty-Slot Hover + Add Shoot Button */}
                        {mode === "admin" && onAddShootAtSlot && (
                          <button
                            type="button"
                            onClick={() => onAddShootAtSlot(dateKey, slot)}
                            className={`min-h-[44px] w-full rounded-xl border border-dashed border-border-subtle hover:border-[#8CC63F] hover:bg-[#8CC63F]/10 text-gray-500 dark:text-gray-400 hover:text-[#0B3B24] dark:hover:text-[#8CC63F] text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                              cellShoots.length === 0
                                ? "flex-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                                : "mt-auto py-1.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Shoot</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

"use client";

import { useState, useMemo } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  LayoutGrid,
  Columns3,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import {
  ScheduleTimeSlot,
  ScheduleVideo,
} from "@/types/api.types";
import { useAuth } from "@/hooks/useAuth";
import { useScheduleData } from "@/hooks/useScheduleData";
import {
  SCHEDULE_CITIES,
  SCHEDULE_STATUSES,
  detectCrewOverlaps,
  formatMonthHeading,
  formatWeekRangeHeading,
  getMonthGridDays,
  getWeekDays,
  isShootCrewConfirmed,
  isUserAssignedToShoot,
  normalizeScheduleStatus,
  toDateKey,
} from "@/utils/scheduleHelpers";
import { safeNumber, safeString } from "@/utils/apiHelpers";
import ScheduleKpiStrip from "./ScheduleKpiStrip";
import ScheduleWeeklyBoard from "./ScheduleWeeklyBoard";
import ScheduleMonthlyCalendar from "./ScheduleMonthlyCalendar";
import ScheduleShootModal from "./ScheduleShootModal";
import CallSheetModal from "./CallSheetModal";

interface SchedulePortalViewProps {
  mode: "admin" | "crew";
}

type ViewMode = "weekly" | "monthly";

export default function SchedulePortalView({ mode }: SchedulePortalViewProps) {
  const { user } = useAuth();
  const {
    schedules,
    companies,
    users,
    usersMap,
    loading,
    isRefreshing,
    loadError,
    refreshSchedules,
    createSchedule,
    updateSchedule,
    deleteSchedule,
    confirmShoot,
  } = useScheduleData();

  const [viewMode, setViewMode] = useState<ViewMode>("weekly");
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [cityFilter, setCityFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [myShootsOnly, setMyShootsOnly] = useState<boolean>(mode === "crew");

  // Modal states
  const [isShootModalOpen, setIsShootModalOpen] = useState(false);
  const [shootToEdit, setShootToEdit] = useState<ScheduleVideo | null>(null);
  const [prefillDateKey, setPrefillDateKey] = useState<string | undefined>();
  const [prefillSlot, setPrefillSlot] = useState<ScheduleTimeSlot | undefined>();
  const [callSheetShoot, setCallSheetShoot] = useState<ScheduleVideo | null>(
    null
  );
  const [confirmingShootId, setConfirmingShootId] = useState<
    string | number | null
  >(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const weekDays = useMemo(() => getWeekDays(anchorDate), [anchorDate]);
  const monthGridDays = useMemo(
    () => getMonthGridDays(anchorDate),
    [anchorDate]
  );

  const periodHeading =
    viewMode === "weekly"
      ? formatWeekRangeHeading(weekDays)
      : formatMonthHeading(anchorDate);

  const navigatePeriod = (direction: -1 | 0 | 1) => {
    if (direction === 0) {
      setAnchorDate(new Date());
      return;
    }
    const next = new Date(anchorDate);
    if (viewMode === "weekly") {
      next.setDate(next.getDate() + direction * 7);
    } else {
      next.setMonth(next.getMonth() + direction);
    }
    setAnchorDate(next);
  };

  // Apply City, Status, and (in crew mode) My Shoots Only filters
  const filteredSchedules = useMemo(() => {
    return schedules.filter((shoot) => {
      if (!shoot) return false;
      if (
        cityFilter !== "ALL" &&
        safeString(shoot.city).toLowerCase() !== cityFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        statusFilter !== "ALL" &&
        normalizeScheduleStatus(shoot.status) !== statusFilter
      ) {
        return false;
      }
      if (mode === "crew" && myShootsOnly) {
        return isUserAssignedToShoot(shoot, user);
      }
      return true;
    });
  }, [schedules, cityFilter, statusFilter, mode, myShootsOnly, user]);

  // Active-week shoots for KPI calculations
  const activeWeekKeys = useMemo(
    () => new Set(weekDays.map((d) => toDateKey(d))),
    [weekDays]
  );

  const activeWeekShoots = useMemo(
    () =>
      schedules.filter((s) => activeWeekKeys.has(toDateKey(s.date))),
    [schedules, activeWeekKeys]
  );

  const kpis = useMemo(() => {
    const shootsCount = activeWeekShoots.length;
    const videosCount = activeWeekShoots.reduce(
      (sum, s) => sum + safeNumber(s.videoCount, 0),
      0
    );
    const confirmedCount = activeWeekShoots.filter((s) =>
      isShootCrewConfirmed(s)
    ).length;
    const overlapSummary = detectCrewOverlaps(activeWeekShoots, usersMap);

    return {
      shootsCount,
      videosCount,
      confirmedCount,
      overlapsCount: overlapSummary.totalOverlaps,
      conflictingShootIds: overlapSummary.conflictingShootIds,
    };
  }, [activeWeekShoots, usersMap]);

  // Keep callSheetShoot synced with latest schedule state after confirm mutation
  const activeCallSheetShoot = useMemo(() => {
    if (!callSheetShoot) return null;
    return (
      schedules.find((s) => String(s.id) === String(callSheetShoot.id)) ||
      callSheetShoot
    );
  }, [callSheetShoot, schedules]);

  const openCreateModal = (dateKey?: string, slot?: ScheduleTimeSlot) => {
    setShootToEdit(null);
    setPrefillDateKey(dateKey);
    setPrefillSlot(slot);
    setIsShootModalOpen(true);
  };

  const openEditModal = (shoot: ScheduleVideo) => {
    setShootToEdit(shoot);
    setPrefillDateKey(undefined);
    setPrefillSlot(undefined);
    setIsShootModalOpen(true);
  };

  const handleSelectShoot = (shoot: ScheduleVideo) => {
    if (mode === "admin") {
      openEditModal(shoot);
    } else {
      setCallSheetShoot(shoot);
    }
  };

  const handleQuickConfirm = async (shoot: ScheduleVideo) => {
    setConfirmingShootId(shoot.id);
    try {
      await confirmShoot(shoot);
    } finally {
      setConfirmingShootId(null);
    }
  };

  const showSuccessBanner = (msg: string) => {
    setBannerMessage(msg);
    setTimeout(() => {
      setBannerMessage((curr) => (curr === msg ? null : curr));
    }, 5000);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B3B24]/10 dark:bg-[#8CC63F]/15 text-[#0B3B24] dark:text-[#8CC63F] text-[10px] font-extrabold uppercase tracking-widest font-mono">
              <CalendarIcon className="w-3 h-3" />
              <span>{mode === "admin" ? "Operations" : "Crew Schedule"}</span>
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            Production Schedule
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            {mode === "admin"
              ? "Plan weekly & monthly shoots, assign crew, and prevent double-bookings."
              : "View upcoming shoots, open digital call sheets, and confirm your assignments."}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => refreshSchedules()}
            disabled={isRefreshing}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-border-subtle bg-bg-surface hover:border-[#8CC63F] text-text-primary text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 text-[#8CC63F] ${
                isRefreshing ? "animate-spin" : ""
              }`}
            />
            <span>Refresh</span>
          </button>

          {mode === "admin" && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] text-xs font-extrabold tracking-wide shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Schedule Shoot</span>
            </button>
          )}
        </div>
      </div>

      {/* Admin Success Banner */}
      {bannerMessage && (
        <div className="p-3.5 rounded-2xl bg-[#8CC63F]/15 border border-[#8CC63F]/40 text-[#0B3B24] dark:text-[#8CC63F] text-xs font-bold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{bannerMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            aria-label="Dismiss banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Load Error Alert */}
      {loadError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => refreshSchedules()}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Admin Executive KPI Strip */}
      {mode === "admin" && (
        <ScheduleKpiStrip
          shootsCount={kpis.shootsCount}
          videosCount={kpis.videosCount}
          confirmedCount={kpis.confirmedCount}
          overlapsCount={kpis.overlapsCount}
        />
      )}

      {/* Filter & Period Control Bar */}
      <div className="rounded-2xl bg-bg-surface border border-border-subtle p-3.5 sm:p-4 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
        {/* Left: Period Navigation + Date Heading */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center rounded-xl border border-border-subtle bg-bg-app p-1">
            <button
              type="button"
              onClick={() => navigatePeriod(-1)}
              className="min-w-[38px] min-h-[38px] rounded-lg hover:bg-bg-surface text-text-primary flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Previous period"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigatePeriod(0)}
              className="min-h-[38px] px-3 rounded-lg hover:bg-bg-surface text-xs font-extrabold text-text-primary transition-colors cursor-pointer"
            >
              {viewMode === "weekly" ? "This Week" : "Today"}
            </button>
            <button
              type="button"
              onClick={() => navigatePeriod(1)}
              className="min-w-[38px] min-h-[38px] rounded-lg hover:bg-bg-surface text-text-primary flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Next period"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h2 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight px-1">
            {periodHeading}
          </h2>
        </div>

        {/* Right: View Switcher + City Pills + Status Dropdown + Crew Toggle */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Segmented Switcher */}
          <div className="inline-flex items-center rounded-xl border border-border-subtle bg-bg-app p-1">
            <button
              type="button"
              onClick={() => setViewMode("weekly")}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === "weekly"
                  ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                  : "text-gray-500 hover:text-text-primary"
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Weekly Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("monthly")}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === "monthly"
                  ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                  : "text-gray-500 hover:text-text-primary"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Monthly Calendar</span>
            </button>
          </div>

          {/* City Filter Pills */}
          <div className="inline-flex items-center rounded-xl border border-border-subtle bg-bg-app p-1">
            {["ALL", ...SCHEDULE_CITIES].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCityFilter(c)}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  cityFilter === c
                    ? "bg-[#8CC63F] text-[#0B3B24] shadow-xs"
                    : "text-gray-500 hover:text-text-primary"
                }`}
              >
                {c === "ALL" ? "All Cities" : c}
              </button>
            ))}
          </div>

          {/* Status Filter Dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="min-h-[44px] px-3 py-2 rounded-xl bg-bg-app border border-border-subtle text-xs font-bold text-text-primary focus:outline-none focus:border-[#8CC63F]"
          >
            <option value="ALL">All Statuses</option>
            {SCHEDULE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {/* Crew Mode: My Shoots Only Toggle */}
          {mode === "crew" && (
            <button
              type="button"
              role="switch"
              aria-checked={myShootsOnly}
              onClick={() => setMyShootsOnly((v) => !v)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                myShootsOnly
                  ? "bg-[#0B3B24] border-[#8CC63F] text-[#8CC63F]"
                  : "bg-bg-app border-border-subtle text-text-primary hover:border-[#8CC63F]"
              }`}
            >
              <span
                className={`w-7 h-4 rounded-full relative transition-colors ${
                  myShootsOnly ? "bg-[#8CC63F]" : "bg-gray-400/40"
                }`}
              >
                <span
                  className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${
                    myShootsOnly ? "left-3.5" : "left-0.5"
                  }`}
                />
              </span>
              <span>My Shoots Only</span>
            </button>
          )}
        </div>
      </div>

      {/* Helpful notice in Crew mode if My Shoots Only filters out all shoots */}
      {mode === "crew" &&
        myShootsOnly &&
        !loading &&
        schedules.length > 0 &&
        filteredSchedules.length === 0 && (
          <div className="p-4 rounded-2xl bg-bg-surface border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-gray-600 dark:text-gray-300 font-medium">
              No shoots are currently matched to your profile under{" "}
              <strong>My Shoots Only</strong>. Toggle it off to view the full
              team production schedule.
            </p>
            <button
              type="button"
              onClick={() => setMyShootsOnly(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B3B24] text-[#8CC63F] text-xs font-bold shrink-0 cursor-pointer"
            >
              Show Full Team Schedule
            </button>
          </div>
        )}

      {/* Calendar Content */}
      {loading ? (
        <div className="rounded-3xl bg-bg-surface border border-border-subtle p-10 text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-full border-2 border-[#8CC63F] border-t-transparent animate-spin" />
          <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
            Loading production schedule...
          </p>
        </div>
      ) : viewMode === "weekly" ? (
        <ScheduleWeeklyBoard
          mode={mode}
          weekDays={weekDays}
          schedules={filteredSchedules}
          usersMap={usersMap}
          conflictingShootIds={
            mode === "admin" ? kpis.conflictingShootIds : undefined
          }
          currentUser={user}
          confirmingShootId={confirmingShootId}
          onSelectShoot={handleSelectShoot}
          onAddShootAtSlot={mode === "admin" ? openCreateModal : undefined}
          onQuickConfirm={mode === "crew" ? handleQuickConfirm : undefined}
        />
      ) : (
        <ScheduleMonthlyCalendar
          mode={mode}
          anchorDate={anchorDate}
          monthGridDays={monthGridDays}
          schedules={filteredSchedules}
          conflictingShootIds={
            mode === "admin" ? kpis.conflictingShootIds : undefined
          }
          onSelectShoot={handleSelectShoot}
          onSelectDay={
            mode === "admin" ? (dateKey) => openCreateModal(dateKey) : undefined
          }
        />
      )}

      {/* Admin Schedule / Edit Shoot Modal */}
      {mode === "admin" && (
        <ScheduleShootModal
          isOpen={isShootModalOpen}
          onClose={() => setIsShootModalOpen(false)}
          shootToEdit={shootToEdit}
          prefillDateKey={prefillDateKey}
          prefillSlot={prefillSlot}
          companies={companies}
          users={users}
          usersMap={usersMap}
          allSchedules={schedules}
          onCreate={async (dto) => {
            const res = await createSchedule(dto);
            showSuccessBanner(`Scheduled shoot for ${dto.clientName} ✓`);
            return res;
          }}
          onUpdate={async (id, dto) => {
            const res = await updateSchedule(id, dto);
            showSuccessBanner("Production schedule updated ✓");
            return res;
          }}
          onDelete={deleteSchedule}
        />
      )}

      {/* Crew Digital Call Sheet Modal */}
      {mode === "crew" && (
        <CallSheetModal
          shoot={activeCallSheetShoot}
          onClose={() => setCallSheetShoot(null)}
          usersMap={usersMap}
          currentUser={user}
          onConfirmShoot={confirmShoot}
        />
      )}
    </div>
  );
}

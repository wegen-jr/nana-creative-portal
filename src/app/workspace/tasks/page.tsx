"use client";

import { useState, useMemo } from "react";
import {
  Search,
  RefreshCw,
  CheckSquare,
  Clock,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Calendar,
  Banknote,
  Layers,
  Send,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  LayoutGrid,
  Columns3,
  List,
  CalendarOff,
} from "lucide-react";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { formatEtb, safeString } from "@/utils/apiHelpers";
import {
  getDynamicTaskStatusOptions,
  getLatestRevisionFeedback,
  getTaskDueDateKey,
  getTaskStatusMeta,
  resolveTaskDetails,
} from "@/utils/workspaceHelpers";
import {
  formatMonthHeading,
  formatWeekRangeHeading,
  getMonthGridDays,
  getWeekDays,
} from "@/utils/scheduleHelpers";
import CreatorTasksMonthlyCalendar from "@/components/tasks/CreatorTasksMonthlyCalendar";
import CreatorTasksWeeklyBoard from "@/components/tasks/CreatorTasksWeeklyBoard";
import CreatorCalendarTaskCard from "@/components/tasks/CreatorCalendarTaskCard";

type TaskViewMode = "monthly" | "weekly" | "list";

export default function MyAssignedTasksPage() {
  const {
    tasks,
    submissionsByTaskId,
    companiesMap,
    servicesMap,
    tiersMap,
    payrollTasksMap,
    loading,
    isRefreshing,
    loadError,
    refreshWorkspace,
    openSubmitDrawer,
  } = useWorkspace();

  const [viewMode, setViewMode] = useState<TaskViewMode>("monthly");
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [urgentOnly, setUrgentOnly] = useState(false);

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

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: tasks.length,
    };
    tasks.forEach((t) => {
      if (!t) return;
      const st = safeString(t.status, "PENDING").toUpperCase();
      counts[st] = (counts[st] ?? 0) + 1;
    });
    return counts;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return tasks.filter((task) => {
      if (!task) return false;
      const info = resolveTaskDetails(
        task,
        companiesMap,
        servicesMap,
        tiersMap,
        undefined,
        payrollTasksMap,
        submissionsByTaskId[task.id]?.[0]
      );
      const title = safeString(task.title).toLowerCase();
      const brief = safeString(task.brief).toLowerCase();

      const matchesSearch =
        !q ||
        title.includes(q) ||
        info.companyName.toLowerCase().includes(q) ||
        info.serviceName.toLowerCase().includes(q) ||
        info.tierName.toLowerCase().includes(q) ||
        brief.includes(q);

      const matchesStatus =
        statusFilter === "ALL" ||
        safeString(task.status).toUpperCase() === statusFilter;
      const matchesUrgent = !urgentOnly || task.isUrgent === true;

      return matchesSearch && matchesStatus && matchesUrgent;
    });
  }, [
    tasks,
    searchTerm,
    statusFilter,
    urgentOnly,
    companiesMap,
    servicesMap,
    tiersMap,
    payrollTasksMap,
    submissionsByTaskId,
  ]);

  const unscheduledTasks = useMemo(
    () => filteredTasks.filter((task) => !getTaskDueDateKey(task)),
    [filteredTasks]
  );

  const statusPills = useMemo(
    () => [
      { key: "ALL", label: "All" },
      ...getDynamicTaskStatusOptions(tasks.map((t) => t?.status)).map((opt) => ({
        key: opt.value,
        label: opt.label,
      })),
    ],
    [tasks]
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
              Assigned Production Pipeline
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            My Tasks
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Inspect client briefs, source asset folders, delivery deadlines, and submit finished work for admin sign-off.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void refreshWorkspace(true)}
            disabled={isRefreshing}
            className="min-h-[44px] p-3 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            title="Refresh my tasks"
          >
            <RefreshCw
              className={`w-4 h-4 ${
                isRefreshing ? "animate-spin text-brand-accent" : ""
              }`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => openSubmitDrawer({ focusForm: true })}
            className="min-h-[44px] px-5 py-3 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md hover:shadow-lg transition-all duration-300 flex items-center gap-2 cursor-pointer hover:-translate-y-0.5"
          >
            <Send className="w-4 h-4" />
            <span>Submit Deliverable</span>
          </button>
        </div>
      </div>

      {/* Non-blocking Error Banner */}
      {loadError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span className="font-medium">{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshWorkspace(false)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search & Filter Pills */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by task title, client, service, or brief..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs sm:text-sm text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400"
            />
          </div>

          <button
            type="button"
            onClick={() => setUrgentOnly(!urgentOnly)}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border shrink-0 ${
              urgentOnly
                ? "bg-red-500/10 text-red-500 border-red-500/30"
                : "border-border-subtle text-gray-500 dark:text-gray-400 hover:text-text-primary bg-bg-app"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Urgent Priority Only</span>
          </button>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {statusPills.map((pill) => {
            const active = statusFilter === pill.key;
            const count = statusCounts[pill.key] ?? 0;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setStatusFilter(pill.key)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer border ${
                  active
                    ? "bg-brand-primary text-white border-brand-accent shadow-sm"
                    : "bg-bg-app text-gray-500 dark:text-gray-300 border-border-subtle hover:border-brand-accent/40 hover:text-text-primary"
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                    active
                      ? "bg-brand-accent text-brand-primary"
                      : "bg-bg-surface text-gray-500 dark:text-gray-400 border border-border-subtle"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Calendar Navigation & View Switcher Bar */}
      <div className="rounded-2xl bg-bg-surface/95 backdrop-blur-md border border-border-subtle p-3.5 sm:p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        {/* Left: Period Navigation + Range Label */}
        {viewMode !== "list" ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center rounded-xl border border-border-subtle bg-bg-app p-1">
              <button
                type="button"
                onClick={() => navigatePeriod(-1)}
                className="min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] rounded-lg hover:bg-bg-surface text-text-primary flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Previous period"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigatePeriod(0)}
                className="min-h-[44px] sm:min-h-[38px] px-3 rounded-lg hover:bg-bg-surface text-xs font-extrabold text-text-primary transition-colors cursor-pointer"
              >
                {viewMode === "weekly" ? "This Week" : "Today"}
              </button>
              <button
                type="button"
                onClick={() => navigatePeriod(1)}
                className="min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] rounded-lg hover:bg-bg-surface text-text-primary flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Next period"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <h2 className="text-sm sm:text-base font-extrabold text-text-primary tracking-tight px-1">
              {periodHeading}
            </h2>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-1">
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
              Showing {filteredTasks.length} assigned{" "}
              {filteredTasks.length === 1 ? "task" : "tasks"}
            </span>
          </div>
        )}

        {/* Right: Segmented View Switcher */}
        <div className="inline-flex flex-wrap items-center rounded-xl border border-border-subtle bg-bg-app p-1 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("monthly")}
            className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === "monthly"
                ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                : "text-gray-500 hover:text-text-primary"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Monthly Calendar</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("weekly")}
            className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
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
            onClick={() => setViewMode("list")}
            className={`min-h-[44px] sm:min-h-[38px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              viewMode === "list"
                ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                : "text-gray-500 hover:text-text-primary"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List View</span>
          </button>
        </div>
      </div>

      {/* Active View: Monthly Calendar, Weekly Board, or List View */}
      {viewMode === "monthly" && (
        <CreatorTasksMonthlyCalendar
          anchorDate={anchorDate}
          monthGridDays={monthGridDays}
          tasks={filteredTasks}
          submissionsByTaskId={submissionsByTaskId}
          companiesMap={companiesMap}
          servicesMap={servicesMap}
          tiersMap={tiersMap}
          payrollTasksMap={payrollTasksMap}
          loading={loading}
          onSelectTask={(task) => openSubmitDrawer({ task, focusForm: true })}
        />
      )}

      {viewMode === "weekly" && (
        <CreatorTasksWeeklyBoard
          weekDays={weekDays}
          tasks={filteredTasks}
          submissionsByTaskId={submissionsByTaskId}
          companiesMap={companiesMap}
          servicesMap={servicesMap}
          tiersMap={tiersMap}
          payrollTasksMap={payrollTasksMap}
          loading={loading}
          onSelectTask={(task) => openSubmitDrawer({ task, focusForm: true })}
        />
      )}

      {/* Unscheduled / No Due Date Strip (Calendar & Weekly modes) */}
      {viewMode !== "list" && !loading && unscheduledTasks.length > 0 && (
        <div className="rounded-2xl bg-bg-surface border border-border-subtle p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarOff className="w-4 h-4 text-[#8CC63F]" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-text-primary">
                Unscheduled / No Due Date
              </h3>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-bg-app border border-border-subtle text-[10px] font-mono font-bold text-gray-500 dark:text-gray-400">
              {unscheduledTasks.length}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {unscheduledTasks.map((task) => (
              <CreatorCalendarTaskCard
                key={task.id}
                task={task}
                submissions={submissionsByTaskId[task.id]}
                companiesMap={companiesMap}
                servicesMap={servicesMap}
                tiersMap={tiersMap}
                payrollTasksMap={payrollTasksMap}
                onSelect={(selected) =>
                  openSubmitDrawer({ task: selected, focusForm: true })
                }
              />
            ))}
          </div>
        </div>
      )}

      {viewMode === "list" && (
      <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden transition-colors">
        {/* Desktop Data Table */}
        <div className="hidden lg:block w-full max-w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-bg-surface z-10 border-b border-border-subtle">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="py-3.5 px-3.5 xl:px-5">Task &amp; Service Tier</th>
                <th className="py-3.5 px-3.5 xl:px-5">Client Company</th>
                <th className="py-3.5 px-3.5 xl:px-5">Deadline &amp; Posting</th>
                <th className="py-3.5 px-3.5 xl:px-5">Locked Rate</th>
                <th className="py-3.5 px-3.5 xl:px-5">Status</th>
                <th className="py-3.5 px-3.5 xl:px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-gray-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-brand-accent" />
                      <span>Loading your assigned tasks...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-gray-400">
                    <div className="max-w-sm mx-auto space-y-2">
                      <CheckSquare className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                      <p className="text-sm font-semibold text-text-primary">
                        No matching tasks found
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {searchTerm || statusFilter !== "ALL" || urgentOnly
                          ? "Try clearing your search or selecting a different status filter."
                          : "Tasks assigned to you by the production team will appear here."}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const info = resolveTaskDetails(
                    task,
                    companiesMap,
                    servicesMap,
                    tiersMap,
                    undefined,
                    payrollTasksMap,
                    submissionsByTaskId[task.id]?.[0]
                  );
                  const statusMeta = getTaskStatusMeta(task.status);
                  const taskSubs = submissionsByTaskId[task.id] || [];
                  const revisionNote =
                    task.status === "REVISION"
                      ? getLatestRevisionFeedback(taskSubs)
                      : null;

                  return (
                    <tr
                      key={task.id}
                      onClick={() => openSubmitDrawer({ task, focusForm: true })}
                      className="hover:bg-border-subtle/25 transition-colors group cursor-pointer"
                    >
                      <td className="py-3 px-3.5 xl:px-5">
                        <div className="min-w-0 max-w-sm space-y-1">
                          <div className="flex items-center gap-2">
                            {task.isUrgent && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/10 text-red-500 border border-red-500/20 shrink-0">
                                URGENT
                              </span>
                            )}
                            <p className="font-bold text-text-primary group-hover:text-brand-accent transition-colors truncate text-sm">
                              {safeString(task.title, "—")}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${info.assetProfile.badgeClass}`}
                            >
                              <Layers className="w-2.5 h-2.5 shrink-0" />
                              <span>{info.assetProfile.departmentName}</span>
                            </span>
                            {info.tierName !== "—" && (
                              <span className="text-[11px] text-gray-400 truncate">
                                • {info.tierName}
                              </span>
                            )}
                          </div>
                          {revisionNote && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-300 truncate">
                              Note: {revisionNote.feedback}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
                          <Building2 className="w-3.5 h-3.5 text-brand-accent shrink-0" />
                          <span>{info.companyName}</span>
                        </span>
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <div
                            className={`flex items-center gap-1.5 font-mono text-xs font-bold ${
                              info.isOverdue
                                ? "text-red-500"
                                : "text-text-primary"
                            }`}
                          >
                            <Calendar className="w-3.5 h-3.5 text-brand-accent" />
                            <span>Due {info.deadlineDisplay}</span>
                          </div>
                          <p className="text-[10px] text-gray-400 font-mono">
                            Post: {info.postingDisplay}
                          </p>
                        </div>
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs">
                          <Banknote className="w-3.5 h-3.5" />
                          <span>{formatEtb(info.rateEtb)}</span>
                        </span>
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${statusMeta.pillClass}`}
                        >
                          {task.status === "APPROVED" && (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          {task.status === "SUBMITTED" && (
                            <Clock className="w-3 h-3" />
                          )}
                          {task.status === "REVISION" && (
                            <RotateCcw className="w-3 h-3" />
                          )}
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>

                      <td
                        className="py-3 px-3.5 xl:px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openSubmitDrawer({ task, focusForm: true })}
                            className="min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-brand-primary dark:hover:text-brand-accent hover:bg-brand-primary/5 dark:hover:bg-brand-accent/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Details</span>
                          </button>

                          {task.status !== "APPROVED" && (
                            <button
                              type="button"
                              onClick={() =>
                                openSubmitDrawer({
                                  task,
                                  focusForm: true,
                                })
                              }
                              className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                                task.status === "REVISION"
                                  ? "bg-amber-600 hover:bg-amber-700 text-white"
                                  : task.status === "PENDING"
                                  ? "bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary"
                                  : "bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-text-primary"
                              }`}
                            >
                              <span>
                                {task.status === "REVISION"
                                  ? "Submit Revision"
                                  : task.status === "PENDING"
                                  ? "Submit Work"
                                  : "Resubmit"}
                              </span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Stacked Card View */}
        <div className="lg:hidden divide-y divide-border-subtle">
          {loading ? (
            <div className="p-8 text-center text-gray-400">
              <RefreshCw className="w-5 h-5 animate-spin text-brand-accent mx-auto mb-2" />
              <p className="text-xs">Loading your tasks...</p>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="p-8 text-center text-gray-400 space-y-2">
              <CheckSquare className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600" />
              <p className="text-xs font-semibold text-text-primary">
                No tasks match your filters
              </p>
            </div>
          ) : (
            filteredTasks.map((task) => {
              const info = resolveTaskDetails(
                task,
                companiesMap,
                servicesMap,
                tiersMap,
                undefined,
                payrollTasksMap,
                submissionsByTaskId[task.id]?.[0]
              );
              const statusMeta = getTaskStatusMeta(task.status);
              const taskSubs = submissionsByTaskId[task.id] || [];
              const revisionNote =
                task.status === "REVISION"
                  ? getLatestRevisionFeedback(taskSubs)
                  : null;

              return (
                <div
                  key={task.id}
                  onClick={() => openSubmitDrawer({ task, focusForm: true })}
                  className="p-4 sm:p-5 space-y-3 cursor-pointer hover:bg-border-subtle/20 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        {task.isUrgent && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/10 text-red-500 border border-red-500/20">
                            URGENT
                          </span>
                        )}
                        <span className="text-[11px] font-bold text-brand-primary dark:text-brand-accent truncate">
                          {info.companyName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${info.assetProfile.badgeClass}`}
                        >
                          {info.assetProfile.departmentName}
                        </span>
                      </div>
                      <h3 className="font-bold text-text-primary text-base truncate">
                        {safeString(task.title, "—")}
                      </h3>
                      {info.tierName !== "—" && (
                        <p className="text-xs text-gray-400 truncate mt-0.5">
                          Tier: {info.tierName}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg inline-block">
                        {formatEtb(info.rateEtb)}
                      </div>
                      <p
                        className={`text-[10px] font-mono mt-1 ${
                          info.isOverdue
                            ? "text-red-500 font-bold"
                            : "text-gray-400"
                        }`}
                      >
                        Due {info.deadlineDisplay}
                      </p>
                    </div>
                  </div>

                  {revisionNote && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-xs">
                      <span className="font-bold">Admin Note: </span>
                      {revisionNote.feedback}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-border-subtle/50 gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full ${statusMeta.pillClass}`}
                    >
                      {statusMeta.label}
                    </span>

                    <div
                      className="flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openSubmitDrawer({ task, focusForm: true })}
                        className="min-h-[44px] px-2.5 text-xs font-semibold text-gray-500 dark:text-gray-300 hover:text-brand-accent cursor-pointer"
                      >
                        Details
                      </button>

                      {task.status !== "APPROVED" && (
                        <button
                          type="button"
                          onClick={() =>
                            openSubmitDrawer({
                              task,
                              focusForm: true,
                            })
                          }
                          className="min-h-[44px] px-3.5 rounded-xl bg-brand-primary/10 dark:bg-brand-primary text-brand-primary dark:text-brand-accent text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <span>
                            {task.status === "REVISION"
                              ? "Submit Revision"
                              : "Submit Work"}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      )}
    </div>
  );
}

"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Plus,
  Search,
  RefreshCw,
  CheckSquare,
  Clock,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Building2,
  User,
  Filter,
  Calendar,
  Banknote,
  Trash2,
  Edit,
  Layers,
  ChevronRight,
  AlertCircle,
  X,
} from "lucide-react";
import {
  Company,
  CurrentPayrollCycleResponse,
  ServiceDepartment,
  ServiceTier,
  Task,
  UserResponseDto,
} from "@/types/api.types";
import taskService from "@/services/taskService";
import companyService from "@/services/companyService";
import serviceDepartmentService from "@/services/serviceDepartmentService";
import userService from "@/services/userService";
import payrollService from "@/services/payrollService";
import { hydratePayrollData } from "@/utils/payrollHydration";
import { useToast } from "@/contexts/ToastContext";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import TaskDrawer, { TaskSaveResult } from "@/components/tasks/TaskDrawer";
import TaskSubmissionDrawer from "@/components/tasks/TaskSubmissionDrawer";
import DeliverableDetailsDrawer, {
  DeliverableDetailsContext,
} from "@/components/common/DeliverableDetailsDrawer";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import CompanyDrawer from "@/components/companies/CompanyDrawer";
import ServiceDrawer from "@/components/services/ServiceDrawer";
import {
  extractErrorMessage,
  formatEtb,
  safeString,
  settledValue,
} from "@/utils/apiHelpers";
import {
  getDynamicTaskStatusOptions,
  resolveTaskDetails,
} from "@/utils/workspaceHelpers";

export default function TasksManagementPage() {
  const toast = useToast();
  const mountedRef = useRef(true);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Relational Lookup Maps
  const [companiesMap, setCompaniesMap] = useState<Record<string, Company>>({});
  const [servicesMap, setServicesMap] = useState<
    Record<string, ServiceDepartment>
  >({});
  const [tiersMap, setTiersMap] = useState<Record<string, ServiceTier>>({});
  const [usersMap, setUsersMap] = useState<Record<string, UserResponseDto>>({});

  // Filter & Search states
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [staffFilter, setStaffFilter] = useState<string>("ALL");
  const [urgentOnly, setUrgentOnly] = useState<boolean>(false);

  // Drawer states
  const [isTaskDrawerOpen, setIsTaskDrawerOpen] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState<Task | null>(null);
  const [selectedTaskForReview, setSelectedTaskForReview] =
    useState<Task | null>(null);
  const [detailsContext, setDetailsContext] =
    useState<DeliverableDetailsContext | null>(null);
  const [isCompanyDrawerOpen, setIsCompanyDrawerOpen] = useState(false);
  const [isServiceDrawerOpen, setIsServiceDrawerOpen] = useState(false);

  // Delete task confirmation modal
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Task assignment announcement banner (auto-dismisses after 6 seconds)
  const [assignmentAnnouncement, setAssignmentAnnouncement] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!assignmentAnnouncement) return;
    const timer = setTimeout(() => {
      setAssignmentAnnouncement(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [assignmentAnnouncement]);

  const [payroll, setPayroll] = useState<CurrentPayrollCycleResponse | null>(
    null
  );

  const fetchTasksAndLookups = useCallback(
    async (showRefreshToast = false) => {
      setLoadError(null);

      const results = await Promise.allSettled([
        taskService.getAllTasks(),
        companyService.getAllCompanies(),
        serviceDepartmentService.getAllServices(true),
        userService.getAllUsers(),
        payrollService.getCurrentCycle(),
      ]);

      if (!mountedRef.current) return;

      const payrollData =
        results[4].status === "fulfilled" ? results[4].value : null;
      setPayroll(payrollData);

      const tasksResult = results[0];
      if (tasksResult.status === "rejected") {
        const msg = extractErrorMessage(
          tasksResult.reason,
          "Failed to load scheduled tasks. Please retry."
        );
        setLoadError(msg);
        toast.error(msg);
      } else if (showRefreshToast) {
        toast.success("Tasks list updated");
      }

      const tasksData = settledValue(tasksResult, []);
      const companiesData = settledValue(results[1], []);
      const servicesData = settledValue(results[2], []);
      const usersData = settledValue(results[3], []);

      setTasks(Array.isArray(tasksData) ? tasksData : []);

      const cMap: Record<string, Company> = {};
      if (Array.isArray(companiesData)) {
        companiesData.forEach((c) => {
          if (c?.id) cMap[c.id] = c;
        });
      }
      setCompaniesMap(cMap);

      const sMap: Record<string, ServiceDepartment> = {};
      const tMap: Record<string, ServiceTier> = {};
      if (Array.isArray(servicesData)) {
        servicesData.forEach((s) => {
          if (!s?.id) return;
          sMap[s.id] = s;
          const tiers = Array.isArray(s.tiers)
            ? s.tiers
            : Array.isArray(s.pricingTiers)
            ? s.pricingTiers
            : [];
          tiers.forEach((t) => {
            if (t?.id) tMap[t.id] = t;
          });
        });
      }
      setServicesMap(sMap);
      setTiersMap(tMap);

      const uMap: Record<string, UserResponseDto> = {};
      if (Array.isArray(usersData)) {
        usersData.forEach((u) => {
          if (u?.id) uMap[u.id] = u;
        });
      }
      setUsersMap(uMap);

      setLoading(false);
      setIsRefreshing(false);
    },
    [toast]
  );

  useEffect(() => {
    mountedRef.current = true;
    void Promise.resolve().then(() => {
      if (mountedRef.current) {
        void fetchTasksAndLookups(false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [fetchTasksAndLookups]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void fetchTasksAndLookups(true);
  };

  const handleOpenCreate = () => {
    setTaskToEdit(null);
    setIsTaskDrawerOpen(true);
  };

  const handleOpenEdit = (task: Task) => {
    setTaskToEdit(task);
    setIsTaskDrawerOpen(true);
  };

  const handleToggleUrgent = async (task: Task) => {
    const nextUrgent = !task.isUrgent;
    try {
      await taskService.toggleUrgent(task.id, nextUrgent);
      toast.success(
        `Task "${safeString(task.title, "Task")}" urgent flag ${
          nextUrgent ? "enabled" : "removed"
        }`
      );
      void fetchTasksAndLookups(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!taskToDelete) return;
    setIsDeleting(true);
    try {
      await taskService.deleteTask(taskToDelete.id);
      toast.success(`Task "${safeString(taskToDelete.title, "Task")}" deleted`);
      setTaskToDelete(null);
      void fetchTasksAndLookups(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsDeleting(false);
    }
  };

  const payrollTasksMap = useMemo(() => {
    const hydrated = hydratePayrollData(payroll, {
      companiesMap,
      servicesMap,
      tiersMap,
      usersMap,
    });
    return hydrated.tasks.reduce<Record<string, Record<string, unknown>>>(
      (acc, item) => {
        if (item.taskId) acc[item.taskId] = item as unknown as Record<string, unknown>;
        return acc;
      },
      {}
    );
  }, [payroll, companiesMap, servicesMap, tiersMap, usersMap]);

  const resolveNames = useCallback(
    (t: Task) =>
      resolveTaskDetails(
        t,
        companiesMap,
        servicesMap,
        tiersMap,
        usersMap,
        payrollTasksMap
      ),
    [companiesMap, servicesMap, tiersMap, usersMap, payrollTasksMap]
  );

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return tasks.filter((t) => {
      if (!t) return false;
      const resolved = resolveNames(t);
      const title = safeString(t.title).toLowerCase();

      const matchesSearch =
        !q ||
        title.includes(q) ||
        resolved.companyName.toLowerCase().includes(q) ||
        resolved.assigneeName.toLowerCase().includes(q) ||
        resolved.serviceName.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === "ALL" || t.status === statusFilter;
      const matchesCompany =
        companyFilter === "ALL" || t.companyId === companyFilter;
      const matchesStaff =
        staffFilter === "ALL" || t.assignedToId === staffFilter;
      const matchesUrgent = !urgentOnly || t.isUrgent === true;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesCompany &&
        matchesStaff &&
        matchesUrgent
      );
    });
  }, [
    tasks,
    searchTerm,
    statusFilter,
    companyFilter,
    staffFilter,
    urgentOnly,
    resolveNames,
  ]);

  // Metrics
  const totalCount = tasks.length;
  const readyForReview = tasks.filter((t) => t?.status === "SUBMITTED").length;
  const revisionCount = tasks.filter((t) => t?.status === "REVISION").length;
  const approvedPayrollCount = tasks.filter(
    (t) => t?.status === "APPROVED"
  ).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Task Assignment Announcement Banner */}
      {assignmentAnnouncement && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-[#0B3B24] border border-[#8CC63F] text-[#F7F9F8] shadow-lg shadow-[#0B3B24]/20"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#8CC63F]/20 border border-[#8CC63F]/40 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-[#8CC63F]" />
            </div>
            <p className="text-xs sm:text-sm font-bold tracking-wide truncate">
              {assignmentAnnouncement}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAssignmentAnnouncement(null)}
            aria-label="Dismiss announcement"
            className="p-1.5 rounded-lg text-[#F7F9F8]/80 hover:text-[#F7F9F8] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
              Production &amp; Calendar Pipeline
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            Tasks Management
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Schedule creator tasks, track delivery deadlines, review submissions, and authorize green-light payouts for the 10th-of-month payroll cycle.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-3 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50 min-h-[44px]"
            title="Refresh tasks"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? "animate-spin text-brand-accent" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-5 py-3 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md hover:shadow-lg transition-all duration-300 flex items-center gap-2 cursor-pointer hover:-translate-y-0.5 min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Task</span>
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
            onClick={handleRefresh}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Total Scheduled
            </span>
            <div className="text-2xl font-extrabold text-text-primary tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={totalCount} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Pipeline deliverables
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-primary dark:text-brand-accent flex items-center justify-center">
            <CheckSquare className="w-5 h-5 text-brand-accent" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Ready for Review
            </span>
            <div className="text-2xl font-extrabold text-blue-500 tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={readyForReview} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Submitted deliverables
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              In Revision
            </span>
            <div className="text-2xl font-extrabold text-amber-500 tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={revisionCount} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Feedback requested
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <RotateCcw className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Approved (Payroll)
            </span>
            <div className="text-2xl font-extrabold text-emerald-500 tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={approvedPayrollCount} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Locked for 10th cycle
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-4 shadow-sm transition-colors">
        <div className="relative w-full lg:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by title, client, creator..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 pl-10 pr-4 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status Filter */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-bg-app border border-border-subtle text-xs min-h-[44px]">
            <Filter className="w-3.5 h-3.5 text-gray-400 ml-2 shrink-0" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-text-primary outline-none py-1.5 px-2 cursor-pointer"
            >
              <option value="ALL" className="bg-bg-surface text-text-primary">
                All Statuses
              </option>
              {getDynamicTaskStatusOptions(tasks.map((t) => t?.status)).map(
                (opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-bg-surface text-text-primary"
                  >
                    {opt.label}
                  </option>
                )
              )}
            </select>
          </div>

          {/* Client Company Filter */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-bg-app border border-border-subtle text-xs min-h-[44px]">
            <Building2 className="w-3.5 h-3.5 text-gray-400 ml-2 shrink-0" />
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-text-primary outline-none py-1.5 px-2 cursor-pointer max-w-[160px] truncate"
            >
              <option value="ALL" className="bg-bg-surface text-text-primary">
                All Clients
              </option>
              {Object.values(companiesMap).map((c) => (
                <option
                  key={c.id}
                  value={c.id}
                  className="bg-bg-surface text-text-primary"
                >
                  {safeString(c.companyName, c.id)}
                </option>
              ))}
            </select>
          </div>

          {/* Staff Member Filter */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-bg-app border border-border-subtle text-xs min-h-[44px]">
            <User className="w-3.5 h-3.5 text-gray-400 ml-2 shrink-0" />
            <select
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-text-primary outline-none py-1.5 px-2 cursor-pointer max-w-[160px] truncate"
            >
              <option value="ALL" className="bg-bg-surface text-text-primary">
                All Staff
              </option>
              {Object.values(usersMap).map((u) => (
                <option
                  key={u.id}
                  value={u.id}
                  className="bg-bg-surface text-text-primary"
                >
                  {safeString(u.name || u.email, u.id)}
                </option>
              ))}
            </select>
          </div>

          {/* Urgent Toggle Button */}
          <button
            type="button"
            onClick={() => setUrgentOnly(!urgentOnly)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
              urgentOnly
                ? "bg-red-500/10 text-red-500 border-red-500/30"
                : "border-border-subtle text-gray-500 hover:text-text-primary bg-bg-app"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Urgent</span>
          </button>
        </div>
      </div>

      {/* Desktop Table / Mobile & Tablet Cards */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden transition-colors">
        {/* Desktop Data Table */}
        <div className="hidden lg:block w-full max-w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-bg-surface z-10 border-b border-border-subtle">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="py-3.5 px-3.5 xl:px-5">Task Title &amp; Deliverable</th>
                <th className="py-3.5 px-3.5 xl:px-5">Client Company</th>
                <th className="py-3.5 px-3.5 xl:px-5">Assigned Creator</th>
                <th className="py-3.5 px-3.5 xl:px-5">Posting Date / Deadline</th>
                <th className="py-3.5 px-3.5 xl:px-5">Locked Rate</th>
                <th className="py-3.5 px-3.5 xl:px-5">Status</th>
                <th className="py-3.5 px-3.5 xl:px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-gray-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-brand-accent" />
                      <span>
                        Loading live tasks and calendar assignments...
                      </span>
                    </div>
                  </td>
                </tr>
              ) : filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-gray-400">
                    <div className="max-w-sm mx-auto space-y-3">
                      <CheckSquare className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                      <p className="text-sm font-semibold text-text-primary">
                        No tasks scheduled
                      </p>
                      <p className="text-xs text-gray-500">
                        {searchTerm ||
                        statusFilter !== "ALL" ||
                        companyFilter !== "ALL" ||
                        staffFilter !== "ALL" ||
                        urgentOnly
                          ? "No tasks match your selected filters."
                          : "Schedule a task onto the calendar to assign creators and lock in payout rates."}
                      </p>
                      <button
                        type="button"
                        onClick={handleOpenCreate}
                        className="mt-2 min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-white hover:bg-brand-accent hover:text-brand-primary font-bold text-xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Schedule Task</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const resolved = resolveNames(task);
                  const status = task.status || "PENDING";

                  return (
                    <tr
                      key={task.id}
                      className="hover:bg-border-subtle/30 transition-colors group cursor-pointer"
                      onClick={() => setSelectedTaskForReview(task)}
                    >
                      {/* Task Title */}
                      <td className="py-3 px-3.5 xl:px-5">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleUrgent(task);
                            }}
                            className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                              task.isUrgent
                                ? "bg-red-500/10 text-red-500"
                                : "text-gray-300 hover:text-gray-500"
                            }`}
                            title={
                              task.isUrgent
                                ? "Remove urgent priority"
                                : "Mark as urgent"
                            }
                          >
                            <AlertTriangle className="w-4 h-4" />
                          </button>

                          <div className="min-w-0 max-w-xs space-y-1">
                            <p className="font-bold text-text-primary group-hover:text-brand-accent transition-colors truncate text-sm">
                              {safeString(task.title, "—")}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${resolved.assetProfile.badgeClass}`}
                              >
                                <Layers className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate max-w-[140px]">
                                  {resolved.assetProfile.departmentName}
                                </span>
                              </span>
                              {resolved.tierName !== "—" && (
                                <span className="text-[11px] text-gray-400 truncate">
                                  • {resolved.tierName}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Company Name */}
                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
                          <Building2 className="w-3.5 h-3.5 text-gray-400" />
                          <span>{resolved.companyName}</span>
                        </span>
                      </td>

                      {/* Assigned Creator */}
                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
                          <User className="w-3.5 h-3.5 text-gray-400" />
                          <span>{resolved.assigneeName}</span>
                        </span>
                      </td>

                      {/* Posting Date / Deadline */}
                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap text-gray-500 dark:text-gray-400">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 font-mono text-xs text-text-primary font-bold">
                            <Calendar className="w-3.5 h-3.5 text-brand-accent" />
                            <span>{task.postingDate || "—"}</span>
                            <span className="text-[11px] font-normal text-gray-400">
                              {task.postingTime || ""}
                            </span>
                          </div>
                          <p className="text-[10px] text-gray-400 font-sans">
                            Due 1 day prior
                          </p>
                        </div>
                      </td>

                      {/* Locked Rate (ETB) */}
                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs">
                          <Banknote className="w-3.5 h-3.5" />
                          <span>{formatEtb(resolved.rateEtb)}</span>
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        {status === "APPROVED" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#0B3B24] text-[#8CC63F]">
                            <CheckCircle2 className="w-3 h-3" />
                            APPROVED
                          </span>
                        )}
                        {status === "SUBMITTED" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                            <Clock className="w-3 h-3" />
                            SUBMITTED
                          </span>
                        )}
                        {status === "REVISION" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
                            <RotateCcw className="w-3 h-3" />
                            REVISION
                          </span>
                        )}
                        {status === "PENDING" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-bg-app border border-border-subtle text-gray-500">
                            PENDING
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3.5 xl:px-5 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setDetailsContext({ task })}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-brand-primary dark:hover:text-brand-accent hover:bg-brand-primary/5 dark:hover:bg-brand-accent/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedTaskForReview(task)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-xs font-semibold text-text-primary hover:text-brand-accent transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <span>Review</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>

                          {status !== "APPROVED" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(task)}
                                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-gray-400 hover:text-brand-accent hover:bg-border-subtle/50 transition-colors cursor-pointer"
                                title="Edit task"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setTaskToDelete(task)}
                                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                                title="Delete task"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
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
              <p className="text-xs">Loading live tasks...</p>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="p-8 text-center text-gray-400 space-y-3">
              <CheckSquare className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600" />
              <p className="text-xs font-semibold text-text-primary">
                No tasks found
              </p>
              <button
                type="button"
                onClick={handleOpenCreate}
                className="min-h-[44px] inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule Task</span>
              </button>
            </div>
          ) : (
            filteredTasks.map((task) => {
              const resolved = resolveNames(task);
              const status = task.status || "PENDING";

              return (
                <div
                  key={task.id}
                  onClick={() => setSelectedTaskForReview(task)}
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
                          {resolved.companyName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${resolved.assetProfile.badgeClass}`}
                        >
                          {resolved.assetProfile.departmentName}
                        </span>
                      </div>
                      <h3 className="font-bold text-text-primary text-base truncate">
                        {safeString(task.title, "—")}
                      </h3>
                      <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                        <User className="w-3 h-3 shrink-0" />
                        <span className="truncate">{resolved.assigneeName}</span>
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg inline-block">
                        {formatEtb(resolved.rateEtb)}
                      </div>
                      <p className="text-[10px] text-gray-400 font-mono mt-1">
                        {task.postingDate || "—"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border-subtle/50 gap-2">
                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                        status === "APPROVED"
                          ? "bg-[#0B3B24] text-[#8CC63F]"
                          : status === "SUBMITTED"
                          ? "bg-blue-500/10 text-blue-500"
                          : status === "REVISION"
                          ? "bg-amber-500/10 text-amber-500"
                          : "bg-bg-app border border-border-subtle text-gray-400"
                      }`}
                    >
                      {status}
                    </span>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {status !== "APPROVED" && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(task)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-brand-accent"
                            title="Edit task"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTaskToDelete(task)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-red-500"
                            title="Delete task"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailsContext({ task })}
                        className="min-h-[44px] px-2.5 text-xs font-semibold text-gray-500 dark:text-gray-300 hover:text-brand-accent cursor-pointer"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTaskForReview(task)}
                        className="min-h-[44px] px-3 text-xs font-bold text-brand-accent flex items-center gap-1 cursor-pointer"
                      >
                        <span>Review</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Schedule / Edit Task Drawer */}
      <TaskDrawer
        isOpen={isTaskDrawerOpen}
        onClose={() => {
          setIsTaskDrawerOpen(false);
          setTaskToEdit(null);
        }}
        taskToEdit={taskToEdit}
        onSuccess={(result?: TaskSaveResult) => {
          if (result?.assignedToId) {
            const mappedUser = usersMap[result.assignedToId];
            const resolvedName =
              mappedUser?.name?.trim() ||
              mappedUser?.email?.trim() ||
              result.assignedUserName ||
              "Creator";
            setAssignmentAnnouncement(
              `Task assigned to ${resolvedName} successfully!`
            );
          }
          void fetchTasksAndLookups(false);
        }}
        onRequestCreateCompany={() => setIsCompanyDrawerOpen(true)}
        onRequestCreateService={() => setIsServiceDrawerOpen(true)}
      />

      {/* Task Submissions Review Drawer */}
      <TaskSubmissionDrawer
        isOpen={!!selectedTaskForReview}
        onClose={() => setSelectedTaskForReview(null)}
        task={selectedTaskForReview}
        onSuccess={() => void fetchTasksAndLookups(false)}
        resolvedNames={
          selectedTaskForReview ? resolveNames(selectedTaskForReview) : undefined
        }
      />

      {/* Deliverable Details Drawer */}
      <DeliverableDetailsDrawer
        isOpen={!!detailsContext}
        onClose={() => setDetailsContext(null)}
        context={detailsContext}
        companiesMap={companiesMap}
        servicesMap={servicesMap}
        tiersMap={tiersMap}
        usersMap={usersMap}
        primaryActionLabel="Open Review & Approval"
        onPrimaryAction={(t) => setSelectedTaskForReview(t)}
      />

      {/* Helper cross-module creation drawers */}
      <CompanyDrawer
        isOpen={isCompanyDrawerOpen}
        onClose={() => setIsCompanyDrawerOpen(false)}
        onSuccess={() => void fetchTasksAndLookups(false)}
        companyToEdit={null}
      />

      <ServiceDrawer
        isOpen={isServiceDrawerOpen}
        onClose={() => setIsServiceDrawerOpen(false)}
        onSuccess={() => void fetchTasksAndLookups(false)}
        serviceToEdit={null}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!taskToDelete}
        onClose={() => setTaskToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Task Assignment"
        message={`Are you sure you want to delete task "${safeString(taskToDelete?.title, "this task")}"? This permanently cancels the scheduled task.`}
        warningNote="Only unapproved tasks can be deleted. This action cannot be reversed."
        confirmText="Delete Task"
        confirmVariant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}

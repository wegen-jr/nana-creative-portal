"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Search,
  RefreshCw,
  ClipboardCheck,
  Clock,
  RotateCcw,
  CheckCircle2,
  ExternalLink,
  FileText,
  User,
  Building2,
  Banknote,
  Filter,
  ChevronRight,
  Video,
  AlertCircle,
  Layers,
  Download,
} from "lucide-react";
import {
  Company,
  ServiceDepartment,
  CurrentPayrollCycleResponse,
  ServiceTier,
  Task,
  TaskSubmission,
  UserResponseDto,
} from "@/types/api.types";
import taskService from "@/services/taskService";
import taskSubmissionService from "@/services/taskSubmissionService";
import companyService from "@/services/companyService";
import serviceDepartmentService from "@/services/serviceDepartmentService";
import userService from "@/services/userService";
import payrollService from "@/services/payrollService";
import { hydratePayrollData } from "@/utils/payrollHydration";
import { useToast } from "@/contexts/ToastContext";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import TaskSubmissionDrawer from "@/components/tasks/TaskSubmissionDrawer";
import DeliverableDetailsDrawer, {
  DeliverableDetailsContext,
} from "@/components/common/DeliverableDetailsDrawer";
import {
  extractErrorMessage,
  formatEtb,
  runBatched,
  safeDateTime,
  safeString,
  settledValue,
} from "@/utils/apiHelpers";
import {
  downloadDeliverableFile,
  getDynamicDeliverableTypeOptions,
  getDynamicTaskStatusOptions,
  getSubmissionMedia,
  isCleanDisplayName,
  openDeliverablePdf,
  resolveTaskDetails,
} from "@/utils/workspaceHelpers";
import { getServiceAssetProfile } from "@/utils/serviceAssetHelpers";

interface SubmissionWithTask extends TaskSubmission {
  parentTask?: Task;
}

export default function TaskSubmissionsPage() {
  const toast = useToast();
  const mountedRef = useRef(true);

  const [submissionsWithTasks, setSubmissionsWithTasks] = useState<
    SubmissionWithTask[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Relational Lookups
  const [companiesMap, setCompaniesMap] = useState<Record<string, Company>>({});
  const [servicesMap, setServicesMap] = useState<
    Record<string, ServiceDepartment>
  >({});
  const [tiersMap, setTiersMap] = useState<Record<string, ServiceTier>>({});
  const [usersMap, setUsersMap] = useState<Record<string, UserResponseDto>>({});
  const [payroll, setPayroll] = useState<CurrentPayrollCycleResponse | null>(
    null
  );

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");

  // Review & Details Drawer states
  const [selectedTaskForReview, setSelectedTaskForReview] =
    useState<Task | null>(null);
  const [detailsContext, setDetailsContext] =
    useState<DeliverableDetailsContext | null>(null);

  const fetchSubmissionsAndLookups = useCallback(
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
          "Failed to load task submissions."
        );
        setLoadError(msg);
        toast.error(msg);
      }

      const tasksData = settledValue(tasksResult, []);
      const companiesData = settledValue(results[1], []);
      const servicesData = settledValue(results[2], []);
      const usersData = settledValue(results[3], []);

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

      const safeTasks = Array.isArray(tasksData) ? tasksData : [];

      // Query submissions per task in controlled batches using Promise.allSettled
      const submissionResults = await runBatched(
        safeTasks,
        async (task) => {
          try {
            const subs = await taskSubmissionService.getSubmissionsByTaskId(
              task.id
            );
            const list =
              Array.isArray(subs) && subs.length > 0
                ? subs
                : Array.isArray(task.submissions)
                ? task.submissions
                : [];
            return list.map((sub) => ({
              ...sub,
              parentTask: task,
            }));
          } catch {
            const fallbackList = Array.isArray(task.submissions)
              ? task.submissions
              : [];
            return fallbackList.map((sub) => ({
              ...sub,
              parentTask: task,
            }));
          }
        },
        5
      );

      if (!mountedRef.current) return;

      const seenIds = new Set<string>();
      const allSubmissions: SubmissionWithTask[] = [];
      submissionResults.forEach((res) => {
        if (res.status === "fulfilled" && Array.isArray(res.value)) {
          res.value.forEach((item) => {
            if (!item) return;
            const dedupeKey = item.id || `${item.taskId}-${item.createdAt}`;
            if (seenIds.has(dedupeKey)) return;
            seenIds.add(dedupeKey);
            allSubmissions.push(item);
          });
        }
      });

      allSubmissions.sort((a, b) => {
        const timeA = new Date(a?.createdAt || 0).getTime() || 0;
        const timeB = new Date(b?.createdAt || 0).getTime() || 0;
        return timeB - timeA;
      });

      setSubmissionsWithTasks(allSubmissions);
      if (showRefreshToast && tasksResult.status === "fulfilled") {
        toast.success("Submissions feed updated");
      }

      setLoading(false);
      setIsRefreshing(false);
    },
    [toast]
  );

  useEffect(() => {
    mountedRef.current = true;
    void Promise.resolve().then(() => {
      if (mountedRef.current) {
        void fetchSubmissionsAndLookups(false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [fetchSubmissionsAndLookups]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void fetchSubmissionsAndLookups(true);
  };

  const payrollTasksMap = useMemo(() => {
    const hydrated = hydratePayrollData(payroll, {
      companiesMap,
      servicesMap,
      tiersMap,
      usersMap,
    });
    return hydrated.tasks.reduce<
      Record<string, { rateEtb?: number; rateUsd?: number }>
    >((acc, item) => {
      if (item.taskId) acc[item.taskId] = item;
      return acc;
    }, {});
  }, [payroll, companiesMap, servicesMap, tiersMap, usersMap]);

  const resolveNames = useCallback(
    (t?: Task, sub?: TaskSubmission) => {
      if (!t) {
        return {
          companyName: "—",
          serviceName: "—",
          serviceCode: "",
          tierName: "—",
          assigneeName: "—",
          assigneeEmail: "",
          rateEtb: 0,
          assetProfile: getServiceAssetProfile(null),
        };
      }
      return resolveTaskDetails(
        t,
        companiesMap,
        servicesMap,
        tiersMap,
        usersMap,
        payrollTasksMap,
        sub
      );
    },
    [companiesMap, servicesMap, tiersMap, usersMap, payrollTasksMap]
  );

  const filteredSubmissions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return submissionsWithTasks.filter((item) => {
      if (!item) return false;
      const task = item.parentTask;
      const resolved = resolveNames(task, item);
      const media = getSubmissionMedia(item, resolved.assetProfile);

      const matchesSearch =
        !q ||
        safeString(task?.title).toLowerCase().includes(q) ||
        resolved.companyName.toLowerCase().includes(q) ||
        resolved.serviceName.toLowerCase().includes(q) ||
        resolved.assigneeName.toLowerCase().includes(q) ||
        safeString(item.notes).toLowerCase().includes(q) ||
        safeString(item.originalName).toLowerCase().includes(q) ||
        safeString(media.href).toLowerCase().includes(q);

      const currentStatus = safeString(
        task?.status || item.status,
        "SUBMITTED"
      ).toUpperCase();
      const matchesStatus =
        statusFilter === "ALL" || currentStatus === statusFilter;

      const resolvedType = item.deliverableType
        ? safeString(item.deliverableType).toUpperCase()
        : media.isVideo
        ? "VIDEO_LINK"
        : media.isFile
        ? "DOCUMENT_FILE"
        : "";
      const matchesType =
        typeFilter === "ALL" || resolvedType === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [
    submissionsWithTasks,
    searchTerm,
    statusFilter,
    typeFilter,
    resolveNames,
  ]);

  const totalSubmissions = submissionsWithTasks.length;
  const readyForReview = submissionsWithTasks.filter(
    (s) => s.parentTask?.status === "SUBMITTED"
  ).length;
  const inRevision = submissionsWithTasks.filter(
    (s) => s.parentTask?.status === "REVISION"
  ).length;
  const approvedCount = submissionsWithTasks.filter(
    (s) => s.parentTask?.status === "APPROVED"
  ).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
              Quality Assurance &amp; Deliverables
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            Task Submissions
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Audit creator video cuts and script deliverables, provide revision notes, and grant final sign-off for billing authorization.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-3 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50 min-h-[44px]"
            title="Refresh submissions"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? "animate-spin text-brand-accent" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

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
              Total Submissions
            </span>
            <div className="text-2xl font-extrabold text-text-primary tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={totalSubmissions} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Versioned deliverables
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-primary dark:text-brand-accent flex items-center justify-center">
            <ClipboardCheck className="w-5 h-5 text-brand-accent" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Awaiting Review
            </span>
            <div className="text-2xl font-extrabold text-blue-500 tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={readyForReview} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Needs admin action
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Revision Cycles
            </span>
            <div className="text-2xl font-extrabold text-amber-500 tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={inRevision} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Staff revisions ongoing
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <RotateCcw className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Approved
            </span>
            <div className="text-2xl font-extrabold text-emerald-500 tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={approvedCount} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Greenlit for payroll
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-4 shadow-sm transition-colors">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search submissions by task, client, notes..."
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
              {getDynamicTaskStatusOptions(
                submissionsWithTasks.map((s) => s.parentTask?.status || s.status)
              ).map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  className="bg-bg-surface text-text-primary"
                >
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Type Filter */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-bg-app border border-border-subtle text-xs">
            <button
              type="button"
              onClick={() => setTypeFilter("ALL")}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                typeFilter === "ALL"
                  ? "bg-bg-surface text-brand-accent shadow-sm"
                  : "text-gray-400 hover:text-text-primary"
              }`}
            >
              All Types
            </button>
            {getDynamicDeliverableTypeOptions(
              submissionsWithTasks.map((s) => s.deliverableType)
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTypeFilter(opt.value)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  typeFilter === opt.value
                    ? "bg-bg-surface text-brand-accent shadow-sm"
                    : "text-gray-400 hover:text-text-primary"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop Table / Mobile & Tablet Cards */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden transition-colors">
        <div className="hidden lg:block w-full max-w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-bg-surface z-10 border-b border-border-subtle">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="py-3.5 px-3.5 xl:px-5">Task &amp; Client</th>
                <th className="py-3.5 px-3.5 xl:px-5">Creator / Submitter</th>
                <th className="py-3.5 px-3.5 xl:px-5">Service Asset</th>
                <th className="py-3.5 px-3.5 xl:px-5">Submission Time</th>
                <th className="py-3.5 px-3.5 xl:px-5">Rate Locked</th>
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
                      <span>Loading live submissions feed...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredSubmissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-gray-400">
                    <div className="max-w-sm mx-auto space-y-3">
                      <ClipboardCheck className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                      <p className="text-sm font-semibold text-text-primary">
                        No submissions found
                      </p>
                      <p className="text-xs text-gray-500">
                        {searchTerm ||
                        statusFilter !== "ALL" ||
                        typeFilter !== "ALL"
                          ? "No submissions match your query or filters."
                          : "Creators submit department-tailored links and files as they complete scheduled tasks."}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredSubmissions.map((sub) => {
                  const parent = sub.parentTask;
                  const resolved = resolveNames(parent, sub);
                  const status = parent?.status || sub.status || "SUBMITTED";
                  const media = getSubmissionMedia(sub, resolved.assetProfile);
                  const submitterName = isCleanDisplayName(sub.submittedBy?.name)
                    ? sub.submittedBy!.name
                    : isCleanDisplayName(sub.user?.name)
                    ? sub.user!.name
                    : resolved.assigneeName;

                  return (
                    <tr
                      key={sub.id}
                      className="hover:bg-border-subtle/30 transition-colors group cursor-pointer"
                      onClick={() =>
                        setDetailsContext({
                          task: parent || null,
                          taskId: parent?.id || sub.taskId,
                          submission: sub,
                        })
                      }
                    >
                      <td className="py-3 px-3.5 xl:px-5">
                        <div className="min-w-0 max-w-xs space-y-1">
                          <p className="font-bold text-text-primary group-hover:text-brand-accent transition-colors truncate text-sm">
                            {safeString(parent?.title, "—")}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] text-gray-400 truncate flex items-center gap-1">
                              <Building2 className="w-3 h-3 text-gray-400 shrink-0" />
                              <span className="truncate">
                                {resolved.companyName}
                              </span>
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${resolved.assetProfile.badgeClass}`}
                            >
                              <Layers className="w-2.5 h-2.5 shrink-0" />
                              <span>{resolved.assetProfile.departmentName}</span>
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
                            <User className="w-3.5 h-3.5 text-gray-400" />
                            <span>{submitterName}</span>
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        {media.href ? (
                          media.isFile ? (
                            <div
                              className="inline-flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  void openDeliverablePdf(
                                    media.href!,
                                    media.originalName
                                  ).catch((err: unknown) =>
                                    toast.error(
                                      err instanceof Error
                                        ? err.message
                                        : "Unable to open PDF file."
                                    )
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold text-xs bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600/25 transition-colors cursor-pointer"
                                title={media.originalName}
                              >
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span className="max-w-[130px] truncate">
                                  {media.originalName}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                                  Open PDF
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void downloadDeliverableFile(
                                    media.href!,
                                    media.downloadName || "deliverable.pdf"
                                  ).catch((err: unknown) =>
                                    toast.error(
                                      err instanceof Error
                                        ? err.message
                                        : "Unable to download file."
                                    )
                                  )
                                }
                                className="p-1.5 rounded-lg bg-bg-app border border-border-subtle text-gray-500 hover:text-brand-accent hover:border-brand-accent/50 transition-colors cursor-pointer"
                                title="Download file"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <a
                              href={media.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold text-xs transition-colors bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20"
                            >
                              <Video className="w-3.5 h-3.5 shrink-0" />
                              <span className="max-w-[170px] truncate">
                                Open Video Link
                              </span>
                              <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                            </a>
                          )
                        ) : (
                          <span className="text-gray-400 text-xs font-medium">
                            Notes only
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap text-gray-500 dark:text-gray-400 font-mono text-[11px]">
                        {safeDateTime(sub.createdAt)}
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs">
                          <Banknote className="w-3.5 h-3.5" />
                          <span>{formatEtb(resolved.rateEtb)}</span>
                        </span>
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        {status === "APPROVED" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#0B3B24] text-[#8CC63F]">
                            APPROVED
                          </span>
                        )}
                        {status === "SUBMITTED" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                            READY FOR REVIEW
                          </span>
                        )}
                        {status === "REVISION" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
                            IN REVISION
                          </span>
                        )}
                        {status === "PENDING" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-bg-app border border-border-subtle text-gray-500">
                            PENDING
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setDetailsContext({
                                task: parent || null,
                                taskId: parent?.id || sub.taskId,
                                submission: sub,
                              })
                            }
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-brand-primary dark:hover:text-brand-accent hover:bg-brand-primary/5 dark:hover:bg-brand-accent/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (parent) setSelectedTaskForReview(parent);
                            }}
                            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-xs font-semibold text-text-primary hover:text-brand-accent transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Review &amp; Approve</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Card View */}
        <div className="lg:hidden divide-y divide-border-subtle">
          {loading ? (
            <div className="p-8 text-center text-gray-400">
              <RefreshCw className="w-5 h-5 animate-spin text-brand-accent mx-auto mb-2" />
              <p className="text-xs">Loading submissions...</p>
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="p-8 text-center text-gray-400 space-y-3">
              <ClipboardCheck className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600" />
              <p className="text-xs font-semibold text-text-primary">
                No submissions found
              </p>
            </div>
          ) : (
            filteredSubmissions.map((sub) => {
              const parent = sub.parentTask;
              const resolved = resolveNames(parent, sub);
              const status = parent?.status || sub.status || "SUBMITTED";
              const media = getSubmissionMedia(sub, resolved.assetProfile);
              const submitterName = isCleanDisplayName(sub.submittedBy?.name)
                ? sub.submittedBy!.name
                : isCleanDisplayName(sub.user?.name)
                ? sub.user!.name
                : resolved.assigneeName;

              return (
                <div
                  key={sub.id}
                  onClick={() =>
                    setDetailsContext({
                      task: parent || null,
                      taskId: parent?.id || sub.taskId,
                      submission: sub,
                    })
                  }
                  className="p-4 sm:p-5 space-y-3 cursor-pointer hover:bg-border-subtle/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-0.5">
                        <p className="text-[10px] font-bold text-brand-accent uppercase truncate">
                          {resolved.companyName}
                        </p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${resolved.assetProfile.badgeClass}`}
                        >
                          {resolved.assetProfile.departmentName}
                        </span>
                      </div>
                      <h4 className="font-bold text-text-primary text-sm truncate">
                        {safeString(parent?.title, "—")}
                      </h4>
                      <p className="text-xs text-gray-400 mt-0.5 truncate">
                        By {submitterName}
                      </p>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg inline-block">
                        {formatEtb(resolved.rateEtb)}
                      </span>
                      <div>
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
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
                      </div>
                    </div>
                  </div>

                  {media.href ? (
                    media.isFile ? (
                      <div
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-bg-app border border-border-subtle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="text-xs font-semibold text-text-primary truncate">
                            {media.originalName}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void openDeliverablePdf(
                                media.href!,
                                media.originalName
                              ).catch((err: unknown) =>
                                toast.error(
                                  err instanceof Error
                                    ? err.message
                                    : "Unable to open PDF file."
                                )
                              )
                            }
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                          >
                            Open PDF
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadDeliverableFile(
                                media.href!,
                                media.downloadName || "deliverable.pdf"
                              ).catch((err: unknown) =>
                                toast.error(
                                  err instanceof Error
                                    ? err.message
                                    : "Unable to download file."
                                )
                              )
                            }
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-border-subtle bg-bg-surface text-text-primary hover:text-brand-accent flex items-center justify-center cursor-pointer"
                            title="Download"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <a
                        href={media.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="min-h-[44px] flex items-center justify-between gap-2 p-2.5 rounded-xl bg-bg-app border border-border-subtle text-xs font-semibold text-blue-500 hover:underline"
                      >
                        <span className="truncate">
                          Open Video Link: {media.href}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    )
                  ) : (
                    <div className="p-2.5 rounded-xl bg-bg-app border border-border-subtle text-xs text-gray-400">
                      Notes only
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-border-subtle/50 gap-2">
                    <span className="text-[10px] font-mono text-gray-400">
                      {safeDateTime(sub.createdAt)}
                    </span>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setDetailsContext({
                            task: parent || null,
                            taskId: parent?.id || sub.taskId,
                            submission: sub,
                          })
                        }
                        className="min-h-[44px] px-2.5 text-xs font-semibold text-gray-500 dark:text-gray-300 hover:text-brand-accent cursor-pointer"
                      >
                        Details
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (parent) setSelectedTaskForReview(parent);
                        }}
                        className="min-h-[44px] px-2 text-xs font-bold text-brand-accent flex items-center gap-1 cursor-pointer"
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

      {/* Review Drawer */}
      <TaskSubmissionDrawer
        isOpen={!!selectedTaskForReview}
        onClose={() => setSelectedTaskForReview(null)}
        task={selectedTaskForReview}
        onSuccess={() => void fetchSubmissionsAndLookups(false)}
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
    </div>
  );
}

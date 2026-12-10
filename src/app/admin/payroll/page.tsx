"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Wallet,
  Banknote,
  RefreshCw,
  Building2,
  Lock,
  History,
  FileCheck,
  AlertCircle,
  ChevronRight,
  Loader2,
  Users,
  Layers,
  ArrowRight,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import {
  Company,
  CurrentPayrollCycleResponse,
  PayrollCycle,
  ServiceDepartment,
  ServiceTier,
  Task,
  UserResponseDto,
} from "@/types/api.types";
import payrollService from "@/services/payrollService";
import taskService from "@/services/taskService";
import companyService from "@/services/companyService";
import serviceDepartmentService from "@/services/serviceDepartmentService";
import userService from "@/services/userService";
import { useToast } from "@/contexts/ToastContext";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import DeliverableDetailsDrawer, {
  DeliverableDetailsContext,
} from "@/components/common/DeliverableDetailsDrawer";
import {
  extractErrorMessage,
  formatEtb,
  safeDate,
  safeNumber,
  safeString,
  settledValue,
} from "@/utils/apiHelpers";
import {
  hydrateArchivedCycle,
  HydratedArchivedCycle,
  HydratedPayrollClientGroup,
  HydratedPayrollStaffGroup,
  hydratePayrollData,
} from "@/utils/payrollHydration";
import {
  doesDateMatchPeriod,
  findClosedCycleForPeriod,
  formatPeriodLabel,
  getNextMonthPeriod,
  sumAmounts,
} from "@/utils/financeMath";

function getDefaultPeriodLabel(): string {
  const today = new Date();
  const nextMonthDate = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const monthFmt = new Intl.DateTimeFormat("en-US", { month: "short" });
  return `${monthFmt.format(today)} 10, ${today.getFullYear()} – ${monthFmt.format(
    nextMonthDate
  )} 9, ${nextMonthDate.getFullYear()}`;
}

export default function PayrollPage() {
  const toast = useToast();
  const mountedRef = useRef(true);

  const [currentPayroll, setCurrentPayroll] =
    useState<CurrentPayrollCycleResponse | null>(null);
  const [payrollHistory, setPayrollHistory] = useState<PayrollCycle[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [companiesMap, setCompaniesMap] = useState<Record<string, Company>>({});
  const [servicesMap, setServicesMap] = useState<
    Record<string, ServiceDepartment>
  >({});
  const [tiersMap, setTiersMap] = useState<Record<string, ServiceTier>>({});
  const [usersMap, setUsersMap] = useState<Record<string, UserResponseDto>>({});

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(
    now.getMonth() + 1
  );

  // Tab: Current Cycle vs Closed Cycles History
  const [activeTab, setActiveTab] = useState<"CURRENT" | "HISTORY">("CURRENT");

  // Close Cycle / Mark Paid Modal
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [isClosingCycle, setIsClosingCycle] = useState(false);
  const [closePeriodLabel, setClosePeriodLabel] = useState(() =>
    formatPeriodLabel(now.getFullYear(), now.getMonth() + 1)
  );
  const [markPaidTarget, setMarkPaidTarget] =
    useState<HydratedPayrollStaffGroup | null>(null);

  // Archived cycle inspection drawer (GET /payroll/{id})
  const [selectedCycle, setSelectedCycle] = useState<PayrollCycle | null>(null);
  const [loadingCycleDetail, setLoadingCycleDetail] = useState(false);

  // Breakdown group & individual deliverable Details drawers
  const [selectedStaffGroup, setSelectedStaffGroup] =
    useState<HydratedPayrollStaffGroup | null>(null);
  const [selectedClientGroup, setSelectedClientGroup] =
    useState<HydratedPayrollClientGroup | null>(null);
  const [detailsContext, setDetailsContext] =
    useState<DeliverableDetailsContext | null>(null);

  const fetchPayrollData = useCallback(
    async (showRefreshToast = false) => {
      setLoadError(null);
      const results = await Promise.allSettled([
        payrollService.getCurrentCycle(),
        payrollService.getPayrollHistory(),
        taskService.getAllTasks(),
        companyService.getAllCompanies(),
        serviceDepartmentService.getAllServices(true),
        userService.getAllUsers(),
      ]);

      if (!mountedRef.current) return;

      const currentRes = results[0];
      if (currentRes.status === "rejected") {
        const msg = extractErrorMessage(
          currentRes.reason,
          "Unable to load current payroll cycle."
        );
        setLoadError(msg);
        toast.error(msg);
      } else {
        setCurrentPayroll(currentRes.value);
        if (currentRes.value.periodLabel) {
          setClosePeriodLabel(currentRes.value.periodLabel);
        }
        if (showRefreshToast) {
          toast.success("Payroll cycle summary updated");
        }
      }

      const historyData = settledValue(results[1], []);
      const tasksData = settledValue(results[2], []);
      const companiesData = settledValue(results[3], []);
      const servicesData = settledValue(results[4], []);
      const usersData = settledValue(results[5], []);

      setPayrollHistory(Array.isArray(historyData) ? historyData : []);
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
        void fetchPayrollData(false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [fetchPayrollData]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void fetchPayrollData(true);
  };

  const handleCloseCycle = async () => {
    setIsClosingCycle(true);
    try {
      await payrollService.closeCycle({
        periodLabel: closePeriodLabel || getDefaultPeriodLabel(),
        etbRate: 1,
        paidOn: new Date().toISOString().split("T")[0],
      });
      toast.success(
        `Payroll cycle "${closePeriodLabel}" marked paid and archived`
      );
      setIsCloseModalOpen(false);
      void fetchPayrollData(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsClosingCycle(false);
    }
  };

  const handleInspectArchivedCycle = async (cycle: PayrollCycle) => {
    setSelectedCycle(cycle);
    setLoadingCycleDetail(true);
    try {
      const detailed = await payrollService.getCycleById(cycle.id);
      if (mountedRef.current && detailed) {
        setSelectedCycle(detailed);
      }
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      if (mountedRef.current) {
        setLoadingCycleDetail(false);
      }
    }
  };

  const lookups = useMemo(
    () => ({
      tasks,
      companiesMap,
      servicesMap,
      tiersMap,
      usersMap,
    }),
    [tasks, companiesMap, servicesMap, tiersMap, usersMap]
  );

  const hydratedPayroll = useMemo(
    () => hydratePayrollData(currentPayroll, lookups),
    [currentPayroll, lookups]
  );

  const hydratedHistory = useMemo<HydratedArchivedCycle[]>(
    () => payrollHistory.map((cycle) => hydrateArchivedCycle(cycle, lookups)),
    [payrollHistory, lookups]
  );

  const hydratedSelectedCycle = useMemo<HydratedArchivedCycle | null>(
    () => (selectedCycle ? hydrateArchivedCycle(selectedCycle, lookups) : null),
    [selectedCycle, lookups]
  );

  const activeClosedCycle = useMemo(() => {
    const match = findClosedCycleForPeriod(
      payrollHistory,
      selectedYear,
      selectedMonth
    );
    return match ? hydrateArchivedCycle(match, lookups) : null;
  }, [payrollHistory, selectedYear, selectedMonth, lookups]);

  const isPeriodClosed = Boolean(activeClosedCycle);

  const currentNow = new Date();
  const isCurrentCalendarMonth =
    selectedYear === currentNow.getFullYear() &&
    selectedMonth === currentNow.getMonth() + 1;

  const periodOpenTasks = useMemo(() => {
    if (isPeriodClosed) return [];
    const filtered = hydratedPayroll.tasks.filter((t) =>
      t.approvedAt
        ? doesDateMatchPeriod(t.approvedAt, selectedYear, selectedMonth)
        : isCurrentCalendarMonth
    );
    return filtered;
  }, [
    isPeriodClosed,
    hydratedPayroll.tasks,
    selectedYear,
    selectedMonth,
    isCurrentCalendarMonth,
  ]);

  const staffGroups = useMemo<HydratedPayrollStaffGroup[]>(() => {
    if (!activeClosedCycle && isCurrentCalendarMonth && periodOpenTasks.length === hydratedPayroll.tasks.length) {
      return hydratedPayroll.byStaff;
    }
    const sourceTasks = activeClosedCycle
      ? activeClosedCycle.tasks
      : periodOpenTasks;
    const map = new Map<string, HydratedPayrollStaffGroup>();
    sourceTasks.forEach((t) => {
      const key = t.staffId || t.staffName || "unassigned";
      const existing = map.get(key) || {
        staffId: t.staffId || "",
        staffName: t.staffName || "Unassigned",
        staffEmail: t.staffEmail || "",
        totalUsd: 0,
        totalEtb: 0,
        taskCount: 0,
        tasks: [],
      };
      existing.tasks.push(t);
      existing.taskCount = existing.tasks.length;
      existing.totalEtb = sumAmounts(existing.tasks.map((x) => x.rateEtb));
      existing.totalUsd = existing.totalEtb;
      map.set(key, existing);
    });
    return Array.from(map.values());
  }, [activeClosedCycle, isCurrentCalendarMonth, periodOpenTasks, hydratedPayroll]);

  const clientGroups = useMemo<HydratedPayrollClientGroup[]>(() => {
    if (!activeClosedCycle && isCurrentCalendarMonth && periodOpenTasks.length === hydratedPayroll.tasks.length) {
      return hydratedPayroll.byClient;
    }
    const sourceTasks = activeClosedCycle
      ? activeClosedCycle.tasks
      : periodOpenTasks;
    const map = new Map<string, HydratedPayrollClientGroup>();
    sourceTasks.forEach((t) => {
      const key = t.companyId || t.companyName || "unknown";
      const existing = map.get(key) || {
        companyId: t.companyId || "",
        companyName: t.companyName || "Unknown Client",
        totalUsd: 0,
        totalEtb: 0,
        taskCount: 0,
        tasks: [],
      };
      existing.tasks.push(t);
      existing.taskCount = existing.tasks.length;
      existing.totalEtb = sumAmounts(existing.tasks.map((x) => x.rateEtb));
      existing.totalUsd = existing.totalEtb;
      map.set(key, existing);
    });
    return Array.from(map.values());
  }, [activeClosedCycle, isCurrentCalendarMonth, periodOpenTasks, hydratedPayroll]);

  const itemizedTasks = activeClosedCycle
    ? activeClosedCycle.tasks
    : periodOpenTasks;
  const totalEtb = activeClosedCycle
    ? activeClosedCycle.totalEtb
    : sumAmounts(periodOpenTasks.map((t) => t.rateEtb));
  const approvedCount = activeClosedCycle
    ? activeClosedCycle.tasks.length
    : periodOpenTasks.length;

  const handleGoToNextMonth = () => {
    const next = getNextMonthPeriod(selectedYear, selectedMonth);
    setSelectedYear(next.year);
    setSelectedMonth(next.month);
    setClosePeriodLabel(formatPeriodLabel(next.year, next.month));
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
              Financial Disbursements &amp; 10th-of-Month Cycle
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            Payroll Management
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Live compensation totals in Ethiopian Birr (ETB) derived directly from approved task submissions and locked tier pricing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isPeriodClosed ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B3B24] text-[#8CC63F] text-xs font-extrabold">
              <Lock className="w-3.5 h-3.5" />
              <span>Month Closed • PAID</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Month Open</span>
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-gray-400 hidden sm:block" />
            <select
              value={selectedMonth}
              onChange={(e) => {
                const m = Number(e.target.value);
                setSelectedMonth(m);
                setClosePeriodLabel(formatPeriodLabel(selectedYear, m));
              }}
              aria-label="Select Month"
              className="h-11 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-bold text-text-primary outline-none cursor-pointer"
            >
              {[
                "January",
                "February",
                "March",
                "April",
                "May",
                "June",
                "July",
                "August",
                "September",
                "October",
                "November",
                "December",
              ].map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => {
                const y = Number(e.target.value);
                setSelectedYear(y);
                setClosePeriodLabel(formatPeriodLabel(y, selectedMonth));
              }}
              aria-label="Select Year"
              className="h-11 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-mono font-bold text-text-primary outline-none cursor-pointer"
            >
              {[selectedYear - 1, selectedYear, selectedYear + 1].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="p-3 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50 min-h-[44px]"
            title="Refresh live payroll"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? "animate-spin text-brand-accent" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {!isPeriodClosed && totalEtb > 0 && (
            <button
              type="button"
              onClick={() => {
                setMarkPaidTarget(null);
                setClosePeriodLabel(
                  formatPeriodLabel(selectedYear, selectedMonth)
                );
                setIsCloseModalOpen(true);
              }}
              className="px-5 py-3 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md transition-all flex items-center gap-2 cursor-pointer min-h-[44px]"
            >
              <Lock className="w-4 h-4" />
              <span>Close Month &amp; Mark Paid</span>
            </button>
          )}

          {isPeriodClosed && (
            <button
              type="button"
              onClick={handleGoToNextMonth}
              className="px-4 py-3 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-[#8CC63F] hover:text-[#0B3B24] font-extrabold text-xs transition-all flex items-center gap-2 cursor-pointer min-h-[44px]"
            >
              <span>Go to Next Month</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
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

      {/* Live Backend Message Status Banner */}
      {hydratedPayroll.message &&
        !/\bUSD\b/i.test(hydratedPayroll.message) &&
        !/1\s*USD/i.test(hydratedPayroll.message) && (
          <div className="p-4 rounded-2xl bg-bg-surface border border-border-subtle shadow-sm flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-primary dark:text-brand-accent flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 text-brand-accent" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block font-mono">
                Cycle Status Message
              </span>
              <p className="text-xs sm:text-sm font-semibold text-text-primary leading-relaxed break-words">
                {hydratedPayroll.message}
              </p>
            </div>
          </div>
        )}

      {/* Financial Metrics Strip (Pure ETB) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Total ETB Payout
            </span>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight mt-1 font-mono">
              {loading ? (
                <div className="h-9 w-32 bg-border-subtle animate-pulse rounded" />
              ) : (
                formatEtb(totalEtb)
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              Open 10th-of-month cycle
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Banknote className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Approved Deliverables
            </span>
            <div className="text-3xl font-extrabold text-text-primary tracking-tight mt-1">
              {loading ? (
                <div className="h-9 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={approvedCount} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              Greenlit for billing
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-brand-primary text-brand-accent flex items-center justify-center shrink-0">
            <FileCheck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Payable Creators
            </span>
            <div className="text-3xl font-extrabold text-text-primary tracking-tight mt-1">
              {loading ? (
                <div className="h-9 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={staffGroups.length} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              Across {clientGroups.length}{" "}
              {clientGroups.length === 1 ? "client" : "clients"}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-bg-app border border-border-subtle text-gray-500 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-brand-accent" />
          </div>
        </div>
      </div>

      {/* Tabs: Active Cycle Breakdown vs Archived History */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("CURRENT")}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "CURRENT"
              ? "bg-brand-primary text-white shadow-sm"
              : "text-gray-400 hover:text-text-primary hover:bg-border-subtle/50"
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Active Cycle Breakdown ({approvedCount} Deliverables)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("HISTORY")}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === "HISTORY"
              ? "bg-brand-primary text-white shadow-sm"
              : "text-gray-400 hover:text-text-primary hover:bg-border-subtle/50"
          }`}
        >
          <History className="w-4 h-4" />
          <span>Archived Payroll Cycles ({hydratedHistory.length})</span>
        </button>
      </div>

      {/* Active Tab View */}
      {activeTab === "CURRENT" && (
        <div className="space-y-6">
          {/* Creator Payout Summaries Card */}
          <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
              <div>
                <h3 className="text-base font-bold text-text-primary tracking-tight">
                  Staff Payout Breakdown
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Earnings grouped by creator based on approved task rates in ETB.
                </p>
              </div>

              <span className="text-xs font-mono font-bold text-gray-400">
                {staffGroups.length}{" "}
                {staffGroups.length === 1 ? "Creator" : "Creators"}
              </span>
            </div>

            {staffGroups.length === 0 ? (
              <div className="py-12 text-center text-gray-400 space-y-2">
                <Wallet className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                <p className="text-sm font-semibold text-text-primary">
                  No approved tasks in active cycle
                </p>
                <p className="text-xs text-gray-500">
                  When submitted deliverables are approved, creator payouts automatically populate here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {staffGroups.map((s) => {
                  const initials = safeString(s.staffName, "CR")
                    .split(" ")
                    .filter(Boolean)
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();

                  return (
                    <div
                      key={s.staffId || s.staffName}
                      className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-3 hover:border-brand-accent/40 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-brand-primary text-brand-accent font-bold text-xs flex items-center justify-center shrink-0">
                          {initials || "CR"}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-text-primary text-sm truncate">
                            {s.staffName}
                          </p>
                          <p className="text-[11px] text-gray-400 truncate font-mono">
                            {s.staffEmail || "—"}
                          </p>
                        </div>
                        {isPeriodClosed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#0B3B24] text-[#8CC63F] shrink-0">
                            PAID
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
                            PENDING
                          </span>
                        )}
                      </div>

                      <div className="pt-2 border-t border-border-subtle/50 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] text-gray-400 uppercase block">
                            Tasks
                          </span>
                          <span className="text-xs font-bold text-text-primary">
                            {safeNumber(s.taskCount)} Approved
                          </span>
                          {isPeriodClosed && activeClosedCycle?.paidOn && (
                            <span className="block text-[10px] text-gray-400 font-mono">
                              Paid: {safeDate(activeClosedCycle.paidOn)}
                            </span>
                          )}
                        </div>

                        <div className="text-right">
                          <span className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 block">
                            {formatEtb(s.totalEtb)}
                          </span>
                          <div className="mt-1 flex items-center justify-end gap-2">
                            {!isPeriodClosed && s.totalEtb > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMarkPaidTarget(s);
                                  setClosePeriodLabel(
                                    formatPeriodLabel(
                                      selectedYear,
                                      selectedMonth
                                    )
                                  );
                                  setIsCloseModalOpen(true);
                                }}
                                className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                Mark Paid
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedStaffGroup(s)}
                              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand-primary dark:text-brand-accent hover:underline cursor-pointer"
                            >
                              <span>Details</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Client Totals Breakdown Card */}
          {clientGroups.length > 0 && (
            <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
                <div>
                  <h3 className="text-base font-bold text-text-primary tracking-tight">
                    Client Company Breakdown
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Approved production spend grouped by registered client company.
                  </p>
                </div>

                <span className="text-xs font-mono font-bold text-gray-400">
                  {clientGroups.length}{" "}
                  {clientGroups.length === 1 ? "Client" : "Clients"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {clientGroups.map((c) => (
                  <div
                    key={c.companyId || c.companyName}
                    className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-3 hover:border-brand-accent/40 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-accent flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-text-primary text-sm truncate">
                          {c.companyName}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {safeNumber(c.taskCount)} Approved Deliverables
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border-subtle/50 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-gray-400 uppercase font-bold">
                        Client Total
                      </span>
                      <div className="text-right">
                        <span className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 block">
                          {formatEtb(c.totalEtb)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedClientGroup(c)}
                          className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand-primary dark:text-brand-accent hover:underline cursor-pointer"
                        >
                          <span>Details</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Itemized Tasks Table (Desktop) + Cards (Mobile/Tablet) */}
          <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden">
            <div className="p-6 border-b border-border-subtle flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-text-primary tracking-tight">
                  Itemized Task Deliverables
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Single source of truth linking every ETB payout back to its approved deliverable.
                </p>
              </div>

              <span className="text-xs font-mono font-bold text-gray-400">
                {itemizedTasks.length} Items
              </span>
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block w-full max-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-bg-surface border-b border-border-subtle text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <tr>
                    <th className="py-3.5 px-3.5 xl:px-5">Task &amp; Service</th>
                    <th className="py-3.5 px-3.5 xl:px-5">Client Company</th>
                    <th className="py-3.5 px-3.5 xl:px-5">Creator</th>
                    <th className="py-3.5 px-3.5 xl:px-5">Approved Date</th>
                    <th className="py-3.5 px-3.5 xl:px-5 text-right">
                      Locked Rate (ETB)
                    </th>
                    <th className="py-3.5 px-3.5 xl:px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {itemizedTasks.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-12 text-center text-gray-400 text-xs"
                      >
                        No unbilled approved tasks in the current billing cycle.
                      </td>
                    </tr>
                  ) : (
                    itemizedTasks.map((t, index) => (
                      <tr
                        key={t.taskId || `${t.title}-${index}`}
                        onClick={() =>
                          setDetailsContext({
                            task: t.parentTask || null,
                            taskId: t.taskId,
                            payrollItem: t,
                            cycleLabel: hydratedPayroll.periodLabel,
                          })
                        }
                        className="hover:bg-border-subtle/30 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-3.5 xl:px-5">
                          <div className="space-y-1 max-w-xs">
                            <p className="font-bold text-text-primary truncate">
                              {t.title}
                            </p>
                            {t.serviceName !== "—" && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${t.assetProfile.badgeClass}`}
                              >
                                <Layers className="w-2.5 h-2.5" />
                                <span>{t.serviceName}</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap text-gray-600 dark:text-gray-300 font-medium">
                          {t.companyName}
                        </td>
                        <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                          <div className="min-w-0">
                            <p className="text-text-primary font-semibold">
                              {t.staffName}
                            </p>
                            {t.staffEmail && (
                              <p className="text-[11px] font-mono text-gray-400">
                                {t.staffEmail}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap font-mono text-gray-400">
                          {safeDate(t.approvedAt)}
                        </td>
                        <td className="py-3 px-3.5 xl:px-5 text-right whitespace-nowrap font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatEtb(t.rateEtb)}
                        </td>
                        <td
                          className="py-3 px-3.5 xl:px-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setDetailsContext({
                                task: t.parentTask || null,
                                taskId: t.taskId,
                                payrollItem: t,
                                cycleLabel: hydratedPayroll.periodLabel,
                              })
                            }
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-brand-primary dark:hover:text-brand-accent hover:bg-brand-primary/5 dark:hover:bg-brand-accent/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Details</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Stacked Cards */}
            <div className="lg:hidden divide-y divide-border-subtle">
              {itemizedTasks.length === 0 ? (
                <div className="p-8 text-center text-gray-400 text-xs">
                  No unbilled approved tasks in the current billing cycle.
                </div>
              ) : (
                itemizedTasks.map((t, index) => (
                  <div
                    key={t.taskId || `${t.title}-${index}`}
                    onClick={() =>
                      setDetailsContext({
                        task: t.parentTask || null,
                        taskId: t.taskId,
                        payrollItem: t,
                        cycleLabel: hydratedPayroll.periodLabel,
                      })
                    }
                    className="p-4 space-y-2.5 cursor-pointer hover:bg-border-subtle/20"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-text-primary truncate">
                          {t.title}
                        </p>
                        <p className="text-xs text-gray-400 truncate mt-0.5">
                          {t.companyName} • {t.staffName}
                        </p>
                        {t.serviceName !== "—" && (
                          <span
                            className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${t.assetProfile.badgeClass}`}
                          >
                            {t.serviceName}
                          </span>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg inline-block">
                          {formatEtb(t.rateEtb)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-border-subtle/50">
                      <p className="text-[11px] font-mono text-gray-400">
                        Approved: {safeDate(t.approvedAt)}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailsContext({
                            task: t.parentTask || null,
                            taskId: t.taskId,
                            payrollItem: t,
                            cycleLabel: hydratedPayroll.periodLabel,
                          });
                        }}
                        className="min-h-[44px] px-2.5 text-xs font-semibold text-brand-primary dark:text-brand-accent inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Details</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* History Tab: Archived Closed Cycles */}
      {activeTab === "HISTORY" && (
        <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden p-6 sm:p-7 space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
            <div>
              <h3 className="text-base font-bold text-text-primary tracking-tight">
                Paid &amp; Archived Payroll Cycles
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Permanent records of closed billing periods and disbursement history in ETB. Select a cycle to inspect itemized deliverables.
              </p>
            </div>
          </div>

          {hydratedHistory.length === 0 ? (
            <div className="py-12 text-center text-gray-400 space-y-2">
              <History className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
              <p className="text-sm font-semibold text-text-primary">
                No archived cycles yet
              </p>
              <p className="text-xs text-gray-500">
                When you close and mark the active cycle paid, it will be archived here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {hydratedHistory.map((cycle) => (
                <button
                  type="button"
                  key={cycle.id}
                  onClick={() => void handleInspectArchivedCycle(cycle)}
                  className="w-full text-left py-4 px-2 -mx-2 rounded-xl hover:bg-border-subtle/20 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer min-h-[44px]"
                >
                  <div className="space-y-1">
                    <p className="font-bold text-text-primary text-sm">
                      {safeString(cycle.periodLabel, "Archived Cycle")}
                    </p>
                    <p className="text-xs text-gray-400 font-mono">
                      Paid On: {safeDate(cycle.paidOn)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                      {formatEtb(cycle.totalEtb)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Staff Payout Group Breakdown Drawer */}
      <SlidingDrawer
        isOpen={!!selectedStaffGroup}
        onClose={() => setSelectedStaffGroup(null)}
        title={selectedStaffGroup?.staffName || "Creator Payout Breakdown"}
        subtitle={
          selectedStaffGroup?.staffEmail ||
          `${selectedStaffGroup?.taskCount || 0} Approved Deliverables`
        }
      >
        {selectedStaffGroup && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">
                  Approved Deliverables
                </span>
                <span className="text-xl font-extrabold text-text-primary mt-1 block">
                  {selectedStaffGroup.taskCount}
                </span>
              </div>
              <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">
                  Total Payout (ETB)
                </span>
                <span className="text-xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                  {formatEtb(selectedStaffGroup.totalEtb)}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Itemized Deliverables
              </h4>
              {selectedStaffGroup.tasks.length === 0 ? (
                <p className="text-xs text-gray-400 p-4 rounded-xl bg-bg-app border border-border-subtle text-center">
                  No itemized task records attached to this creator summary.
                </p>
              ) : (
                <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-app overflow-hidden">
                  {selectedStaffGroup.tasks.map((item, idx) => (
                    <div
                      key={item.taskId || `${item.title}-${idx}`}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-text-primary truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-gray-400 truncate">
                          {item.companyName} • {safeDate(item.approvedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatEtb(item.rateEtb)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDetailsContext({
                              task: item.parentTask || null,
                              taskId: item.taskId,
                              payrollItem: item,
                              cycleLabel: hydratedPayroll.periodLabel,
                            })
                          }
                          className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-brand-primary dark:text-brand-accent hover:bg-brand-primary/10 cursor-pointer"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SlidingDrawer>

      {/* Client Company Group Breakdown Drawer */}
      <SlidingDrawer
        isOpen={!!selectedClientGroup}
        onClose={() => setSelectedClientGroup(null)}
        title={selectedClientGroup?.companyName || "Client Spend Breakdown"}
        subtitle={`${selectedClientGroup?.taskCount || 0} Approved Deliverables`}
      >
        {selectedClientGroup && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">
                  Approved Deliverables
                </span>
                <span className="text-xl font-extrabold text-text-primary mt-1 block">
                  {selectedClientGroup.taskCount}
                </span>
              </div>
              <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">
                  Client Total (ETB)
                </span>
                <span className="text-xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                  {formatEtb(selectedClientGroup.totalEtb)}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Itemized Deliverables
              </h4>
              {selectedClientGroup.tasks.length === 0 ? (
                <p className="text-xs text-gray-400 p-4 rounded-xl bg-bg-app border border-border-subtle text-center">
                  No itemized task records attached to this client summary.
                </p>
              ) : (
                <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-app overflow-hidden">
                  {selectedClientGroup.tasks.map((item, idx) => (
                    <div
                      key={item.taskId || `${item.title}-${idx}`}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-text-primary truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-gray-400 truncate">
                          {item.staffName} • {safeDate(item.approvedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatEtb(item.rateEtb)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDetailsContext({
                              task: item.parentTask || null,
                              taskId: item.taskId,
                              payrollItem: item,
                              cycleLabel: hydratedPayroll.periodLabel,
                            })
                          }
                          className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-brand-primary dark:text-brand-accent hover:bg-brand-primary/10 cursor-pointer"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SlidingDrawer>

      {/* Archived Cycle Details Drawer */}
      <SlidingDrawer
        isOpen={!!hydratedSelectedCycle}
        onClose={() => setSelectedCycle(null)}
        title={hydratedSelectedCycle?.periodLabel || "Archived Payroll Cycle"}
        subtitle={`Paid on ${safeDate(hydratedSelectedCycle?.paidOn)} • Pure ETB`}
      >
        {hydratedSelectedCycle && (
          <div className="space-y-6">
            <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
              <span className="text-[10px] font-bold uppercase text-gray-400 block">
                Total Paid (ETB)
              </span>
              <span className="text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                {formatEtb(hydratedSelectedCycle.totalEtb)}
              </span>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Itemized Deliverables
              </h4>

              {loadingCycleDetail ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin text-brand-accent" />
                  <span>Loading archived cycle breakdown...</span>
                </div>
              ) : hydratedSelectedCycle.tasks.length === 0 ? (
                <p className="text-xs text-gray-400 p-4 rounded-xl bg-bg-app border border-border-subtle text-center">
                  No itemized task records attached to this cycle summary.
                </p>
              ) : (
                <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-app overflow-hidden">
                  {hydratedSelectedCycle.tasks.map((item, idx) => (
                    <div
                      key={item.taskId || `${item.title}-${idx}`}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-text-primary truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-gray-400 truncate">
                          {item.companyName} • {item.staffName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatEtb(item.rateEtb)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDetailsContext({
                              task: item.parentTask || null,
                              taskId: item.taskId,
                              payrollItem: item,
                              cycleLabel: hydratedSelectedCycle.periodLabel,
                              isPaidCycle: true,
                            })
                          }
                          className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-brand-primary dark:text-brand-accent hover:bg-brand-primary/10 cursor-pointer"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SlidingDrawer>

      {/* Deliverable Details Drawer */}
      <DeliverableDetailsDrawer
        isOpen={!!detailsContext}
        onClose={() => setDetailsContext(null)}
        context={detailsContext}
        companiesMap={companiesMap}
        servicesMap={servicesMap}
        tiersMap={tiersMap}
        usersMap={usersMap}
      />

      {/* Close Cycle / Mark Paid Confirmation Modal */}
      <ConfirmationModal
        isOpen={isCloseModalOpen}
        onClose={() => {
          setIsCloseModalOpen(false);
          setMarkPaidTarget(null);
        }}
        onConfirm={handleCloseCycle}
        title={
          markPaidTarget
            ? `Mark ${markPaidTarget.staffName} Paid & Close Period`
            : "Close & Mark Payroll Cycle Paid"
        }
        message={
          markPaidTarget
            ? `Creator: ${markPaidTarget.staffName} • Period: ${closePeriodLabel} • Approved Tasks: ${safeNumber(
                markPaidTarget.taskCount
              )} • Creator Payout: ${formatEtb(
                markPaidTarget.totalEtb
              )}. Confirming settles the active "${closePeriodLabel}" cycle (${formatEtb(
                totalEtb
              )} across ${approvedCount} deliverables) via POST /payroll/close and resets active payouts to 0.00 ETB.`
            : `Are you ready to mark cycle "${closePeriodLabel}" paid for ${formatEtb(
                totalEtb
              )}? This locks all ${approvedCount} approved deliverables and resets the active payout to 0.00 ETB.`
        }
        warningNote="Closed cycles are permanently archived and cannot be reopened."
        confirmText="Confirm & Mark Paid"
        confirmVariant="warning"
        isLoading={isClosingCycle}
      />
    </div>
  );
}

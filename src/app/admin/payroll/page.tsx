"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Wallet,
  DollarSign,
  TrendingUp,
  RefreshCw,
  Building2,
  Lock,
  History,
  FileCheck,
  AlertCircle,
  ChevronRight,
  Loader2,
} from "lucide-react";
import {
  CurrentPayrollCycleResponse,
  PayrollCycle,
  PayrollTaskItem,
} from "@/types/api.types";
import payrollService from "@/services/payrollService";
import { useToast } from "@/contexts/ToastContext";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import {
  extractErrorMessage,
  safeDate,
  safeNumber,
  safeString,
  settledValue,
} from "@/utils/apiHelpers";

function getDefaultPeriodLabel(): string {
  const today = new Date();
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const curMonth = monthNames[today.getMonth()];
  const nextMonth = monthNames[(today.getMonth() + 1) % 12];
  return `${curMonth} 10, ${today.getFullYear()} – ${nextMonth} 9, ${today.getFullYear()}`;
}

export default function PayrollPage() {
  const toast = useToast();
  const mountedRef = useRef(true);

  const [currentPayroll, setCurrentPayroll] =
    useState<CurrentPayrollCycleResponse | null>(null);
  const [payrollHistory, setPayrollHistory] = useState<PayrollCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Separate editable rate input from debounced API query rate
  const [etbInput, setEtbInput] = useState<string>("130");
  const [appliedEtbRate, setAppliedEtbRate] = useState<number>(130);

  // Tab: Current Cycle vs Closed Cycles History
  const [activeTab, setActiveTab] = useState<"CURRENT" | "HISTORY">("CURRENT");

  // Close Cycle Modal
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [isClosingCycle, setIsClosingCycle] = useState(false);
  const [closePeriodLabel, setClosePeriodLabel] = useState(() =>
    getDefaultPeriodLabel()
  );

  // Archived cycle inspection drawer (GET /payroll/{id})
  const [selectedCycle, setSelectedCycle] = useState<PayrollCycle | null>(null);
  const [loadingCycleDetail, setLoadingCycleDetail] = useState(false);

  // Debounce ETB input updates so typing never triggers request storms
  useEffect(() => {
    const parsed = parseFloat(etbInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    const timer = setTimeout(() => {
      setAppliedEtbRate(parsed);
    }, 500);

    return () => clearTimeout(timer);
  }, [etbInput]);

  const fetchPayrollData = useCallback(
    async (rate: number, showRefreshToast = false) => {
      setLoadError(null);
      const results = await Promise.allSettled([
        payrollService.getCurrentCycle(rate),
        payrollService.getPayrollHistory(),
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
      setPayrollHistory(Array.isArray(historyData) ? historyData : []);

      setLoading(false);
      setIsRefreshing(false);
    },
    [toast]
  );

  useEffect(() => {
    mountedRef.current = true;
    void Promise.resolve().then(() => {
      if (mountedRef.current) {
        void fetchPayrollData(appliedEtbRate, false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [appliedEtbRate, fetchPayrollData]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void fetchPayrollData(appliedEtbRate, true);
  };

  const handleCloseCycle = async () => {
    setIsClosingCycle(true);
    try {
      await payrollService.closeCycle({
        periodLabel: closePeriodLabel || getDefaultPeriodLabel(),
        etbRate: appliedEtbRate,
        paidOn: new Date().toISOString().split("T")[0],
      });
      toast.success(
        `Payroll cycle "${closePeriodLabel}" marked paid and archived`
      );
      setIsCloseModalOpen(false);
      void fetchPayrollData(appliedEtbRate, false);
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

  const staffGroups = useMemo(
    () => (Array.isArray(currentPayroll?.byStaff) ? currentPayroll.byStaff : []),
    [currentPayroll]
  );

  const clientGroups = useMemo(
    () =>
      Array.isArray(currentPayroll?.byClient) ? currentPayroll.byClient : [],
    [currentPayroll]
  );

  // Build itemized tasks directly from GET /payroll/current payload
  const itemizedTasks = useMemo<PayrollTaskItem[]>(() => {
    if (
      Array.isArray(currentPayroll?.tasks) &&
      currentPayroll.tasks.length > 0
    ) {
      return currentPayroll.tasks;
    }

    const fromStaff = staffGroups.flatMap((group) =>
      (Array.isArray(group.tasks) ? group.tasks : []).map((t) => ({
        ...t,
        staffName: t.staffName || group.staffName,
        staffEmail: t.staffEmail || group.staffEmail,
      }))
    );

    if (fromStaff.length > 0) return fromStaff;

    return clientGroups.flatMap((group) =>
      (Array.isArray(group.tasks) ? group.tasks : []).map((t) => ({
        ...t,
        companyName: t.companyName || group.companyName,
      }))
    );
  }, [currentPayroll, staffGroups, clientGroups]);

  const totalUsd = safeNumber(currentPayroll?.totalUsd, 0);
  const totalEtb = safeNumber(
    currentPayroll?.totalEtb,
    totalUsd * appliedEtbRate
  );
  const approvedCount = safeNumber(
    currentPayroll?.totalApprovedTasks,
    itemizedTasks.length > 0
      ? itemizedTasks.length
      : staffGroups.reduce((sum, g) => sum + safeNumber(g.taskCount, 0), 0)
  );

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
            Live compensation totals derived from approved task submissions and locked tier pricing in the open 10th-of-month billing cycle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* ETB Rate Control */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-bg-app border border-border-subtle text-xs min-h-[44px]">
            <span className="font-bold text-gray-400 uppercase text-[10px]">
              1 USD =
            </span>
            <input
              type="number"
              min="1"
              step="0.01"
              value={etbInput}
              onChange={(e) => setEtbInput(e.target.value)}
              onBlur={() => {
                const parsed = parseFloat(etbInput);
                if (!Number.isFinite(parsed) || parsed <= 0) {
                  setEtbInput("130");
                  setAppliedEtbRate(130);
                }
              }}
              className="w-16 h-8 px-2 font-mono font-bold text-text-primary rounded-lg bg-bg-surface border border-border-subtle outline-none text-xs text-center"
              title="Exchange Rate USD to ETB"
            />
            <span className="font-bold text-text-primary text-xs">ETB</span>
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

          {totalUsd > 0 && (
            <button
              type="button"
              onClick={() => setIsCloseModalOpen(true)}
              className="px-5 py-3 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md transition-all flex items-center gap-2 cursor-pointer min-h-[44px]"
            >
              <Lock className="w-4 h-4" />
              <span>Close &amp; Mark Paid</span>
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
      {currentPayroll?.message && (
        <div className="p-4 rounded-2xl bg-bg-surface border border-border-subtle shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-primary dark:text-brand-accent flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-brand-accent" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block font-mono">
              Cycle Status Message
            </span>
            <p className="text-xs sm:text-sm font-semibold text-text-primary leading-relaxed break-words">
              {currentPayroll.message}
            </p>
          </div>
        </div>
      )}

      {/* Financial Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Total USD Payout
            </span>
            <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight mt-1 font-mono">
              {loading ? (
                <div className="h-9 w-24 bg-border-subtle animate-pulse rounded" />
              ) : (
                `$${totalUsd.toFixed(2)}`
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              Open 10th-of-month cycle
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex items-center justify-between hover:-translate-y-0.5 transition-all">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Equivalent in ETB
            </span>
            <div className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight mt-1 font-mono">
              {loading ? (
                <div className="h-9 w-32 bg-border-subtle animate-pulse rounded" />
              ) : (
                `${totalEtb.toLocaleString(undefined, {
                  maximumFractionDigits: 2,
                })} ETB`
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-1">
              Applied rate: 1 USD = {appliedEtbRate} ETB
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-brand-primary text-brand-accent flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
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
          <div className="w-12 h-12 rounded-xl bg-bg-app border border-border-subtle text-gray-500 flex items-center justify-center shrink-0">
            <FileCheck className="w-6 h-6 text-brand-accent" />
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
          <span>Archived Payroll Cycles ({payrollHistory.length})</span>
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
                  Earnings grouped by creator based on approved task rates.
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
                      className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-brand-primary text-brand-accent font-bold text-xs flex items-center justify-center shrink-0">
                          {initials || "CR"}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-text-primary text-sm truncate">
                            {safeString(s.staffName, "Assigned Creator")}
                          </p>
                          <p className="text-[11px] text-gray-400 truncate font-mono">
                            {s.staffEmail || "Staff Creator"}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-border-subtle/50 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-gray-400 uppercase block">
                            Tasks
                          </span>
                          <span className="text-xs font-bold text-text-primary">
                            {safeNumber(s.taskCount)} Approved
                          </span>
                        </div>

                        <div className="text-right">
                          <span className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 block">
                            ${safeNumber(s.totalUsd).toFixed(2)} USD
                          </span>
                          <span className="text-[10px] text-gray-400 font-mono block">
                            {safeNumber(s.totalEtb).toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })}{" "}
                            ETB
                          </span>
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
                    Client Account Breakdown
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
                    className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-accent flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-text-primary text-sm truncate">
                          {safeString(c.companyName, "Client Account")}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {safeNumber(c.taskCount)} Approved Deliverables
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border-subtle/50 flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 uppercase font-bold">
                        Client Total
                      </span>
                      <div className="text-right">
                        <span className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 block">
                          ${safeNumber(c.totalUsd).toFixed(2)} USD
                        </span>
                        <span className="text-[10px] text-gray-400 font-mono block">
                          {safeNumber(c.totalEtb).toLocaleString(undefined, {
                            maximumFractionDigits: 2,
                          })}{" "}
                          ETB
                        </span>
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
                  Single source of truth linking every payout back to its approved deliverable.
                </p>
              </div>

              <span className="text-xs font-mono font-bold text-gray-400">
                {itemizedTasks.length} Items
              </span>
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[750px]">
                <thead className="bg-bg-surface border-b border-border-subtle text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <tr>
                    <th className="py-3.5 px-6">Task Title</th>
                    <th className="py-3.5 px-6">Client Company</th>
                    <th className="py-3.5 px-6">Creator</th>
                    <th className="py-3.5 px-6">Approved Date</th>
                    <th className="py-3.5 px-6 text-right">
                      Locked Rate (USD)
                    </th>
                    <th className="py-3.5 px-6 text-right">
                      Equivalent (ETB)
                    </th>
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
                    itemizedTasks.map((t, index) => {
                      const rate = safeNumber(t.rateUsd, 0);
                      const rateEtb = safeNumber(
                        t.rateEtb,
                        rate * appliedEtbRate
                      );

                      return (
                        <tr
                          key={t.taskId || `${t.title}-${index}`}
                          className="hover:bg-border-subtle/30 transition-colors"
                        >
                          <td className="py-3.5 px-6 font-bold text-text-primary">
                            {safeString(t.title, "Approved Deliverable")}
                          </td>
                          <td className="py-3.5 px-6 whitespace-nowrap text-gray-500 dark:text-gray-300">
                            {safeString(t.companyName, "Client Account")}
                          </td>
                          <td className="py-3.5 px-6 whitespace-nowrap text-text-primary font-medium">
                            {safeString(t.staffName, "Assigned Creator")}
                          </td>
                          <td className="py-3.5 px-6 whitespace-nowrap font-mono text-gray-400">
                            {safeDate(t.approvedAt)}
                          </td>
                          <td className="py-3.5 px-6 text-right whitespace-nowrap font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            ${rate.toFixed(2)}
                          </td>
                          <td className="py-3.5 px-6 text-right whitespace-nowrap font-mono text-text-primary">
                            {rateEtb.toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })}{" "}
                            ETB
                          </td>
                        </tr>
                      );
                    })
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
                itemizedTasks.map((t, index) => {
                  const rate = safeNumber(t.rateUsd, 0);
                  const rateEtb = safeNumber(t.rateEtb, rate * appliedEtbRate);

                  return (
                    <div
                      key={t.taskId || `${t.title}-${index}`}
                      className="p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-text-primary truncate">
                            {safeString(t.title, "Approved Deliverable")}
                          </p>
                          <p className="text-xs text-gray-400 truncate mt-0.5">
                            {safeString(t.companyName, "Client Account")} •{" "}
                            {safeString(t.staffName, "Assigned Creator")}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 block">
                            ${rate.toFixed(2)}
                          </span>
                          <span className="font-mono text-[10px] text-gray-400 block">
                            {rateEtb.toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })}{" "}
                            ETB
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] font-mono text-gray-400">
                        Approved: {safeDate(t.approvedAt)}
                      </p>
                    </div>
                  );
                })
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
                Permanent records of closed billing periods and disbursement history. Select a cycle to view itemized tasks.
              </p>
            </div>
          </div>

          {payrollHistory.length === 0 ? (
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
              {payrollHistory.map((cycle) => (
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
                    <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400 font-mono">
                      <span>Paid On: {safeDate(cycle.paidOn)}</span>
                      <span>•</span>
                      <span>
                        Rate: 1 USD = {safeNumber(cycle.etbRate, 130)} ETB
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <div className="text-left sm:text-right">
                      <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400 block">
                        ${safeNumber(cycle.totalUsd).toFixed(2)} USD
                      </span>
                      <span className="font-mono text-xs text-gray-400 block">
                        {safeNumber(cycle.totalEtb).toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}{" "}
                        ETB
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Archived Cycle Details Drawer */}
      <SlidingDrawer
        isOpen={!!selectedCycle}
        onClose={() => setSelectedCycle(null)}
        title={selectedCycle?.periodLabel || "Archived Payroll Cycle"}
        subtitle={`Paid on ${safeDate(selectedCycle?.paidOn)} • Rate 1 USD = ${safeNumber(
          selectedCycle?.etbRate,
          130
        )} ETB`}
      >
        {selectedCycle && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">
                  Total Paid (USD)
                </span>
                <span className="text-xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 mt-1 block">
                  ${safeNumber(selectedCycle.totalUsd).toFixed(2)}
                </span>
              </div>
              <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">
                  Total Paid (ETB)
                </span>
                <span className="text-xl font-extrabold font-mono text-text-primary mt-1 block">
                  {safeNumber(selectedCycle.totalEtb).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}{" "}
                  ETB
                </span>
              </div>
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
              ) : !Array.isArray(selectedCycle.tasks) ||
                selectedCycle.tasks.length === 0 ? (
                <p className="text-xs text-gray-400 p-4 rounded-xl bg-bg-app border border-border-subtle text-center">
                  No itemized task records attached to this cycle summary.
                </p>
              ) : (
                <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-app overflow-hidden">
                  {selectedCycle.tasks.map((item, idx) => (
                    <div
                      key={item.taskId || `${item.title}-${idx}`}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-text-primary truncate">
                          {safeString(item.title, "Deliverable")}
                        </p>
                        <p className="text-[11px] text-gray-400 truncate">
                          {safeString(item.companyName, "Client")} •{" "}
                          {safeString(item.staffName, "Creator")}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        ${safeNumber(item.rateUsd).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SlidingDrawer>

      {/* Close Cycle Confirmation Modal */}
      <ConfirmationModal
        isOpen={isCloseModalOpen}
        onClose={() => setIsCloseModalOpen(false)}
        onConfirm={handleCloseCycle}
        title="Close & Mark Payroll Cycle Paid"
        message={`Are you ready to mark cycle "${closePeriodLabel}" paid for $${totalUsd.toFixed(2)} USD (${totalEtb.toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB)? This locks all ${approvedCount} approved deliverables and resets the active payout to $0.`}
        warningNote="Closed cycles are permanently archived and cannot be reopened."
        confirmText="Confirm & Archive Cycle"
        confirmVariant="warning"
        isLoading={isClosingCycle}
      />
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Eye,
  Layers,
  RefreshCw,
  Search,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import { formatEtb, safeDate, safeString } from "@/utils/apiHelpers";
import { HydratedPayrollClientGroup } from "@/utils/payrollHydration";
import {
  doesDateMatchPeriod,
  formatETB,
  formatPeriodLabel,
  sumAmounts,
} from "@/utils/financeMath";

const MONTH_NAMES = [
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
];

export default function MyEarningsPage() {
  const {
    tasks,
    companiesMap,
    hydratedPayroll,
    loading,
    isRefreshing,
    loadError,
    refreshWorkspace,
    openDetailsDrawer,
  } = useWorkspace();

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(
    now.getMonth() + 1
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedClientGroup, setSelectedClientGroup] =
    useState<HydratedPayrollClientGroup | null>(null);

  const isCurrentCalendarMonth =
    selectedYear === now.getFullYear() && selectedMonth === now.getMonth() + 1;

  // Open-cycle payable tasks strictly isolated to selected (year, month)
  const approvedTasks = useMemo(() => {
    return hydratedPayroll.tasks.filter((t) =>
      t.approvedAt
        ? doesDateMatchPeriod(t.approvedAt, selectedYear, selectedMonth)
        : isCurrentCalendarMonth
    );
  }, [
    hydratedPayroll.tasks,
    selectedYear,
    selectedMonth,
    isCurrentCalendarMonth,
  ]);

  const openTaskIds = useMemo(
    () => new Set(hydratedPayroll.tasks.map((t) => t.taskId)),
    [hydratedPayroll.tasks]
  );

  // Settled / Paid historical approved tasks for the selected (year, month)
  const paidHistoryTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (safeString(t.status).toUpperCase() !== "APPROVED") return false;
      if (openTaskIds.has(t.id)) return false;
      const refDate = t.approvedAt || t.updatedAt || t.createdAt;
      return doesDateMatchPeriod(refDate, selectedYear, selectedMonth);
    });
  }, [tasks, openTaskIds, selectedYear, selectedMonth]);

  const paidHistoryTotalEtb = useMemo(
    () =>
      sumAmounts(
        paidHistoryTasks.map((t) => t.rateLockedEtb ?? t.rateLockedUsd ?? 0)
      ),
    [paidHistoryTasks]
  );

  const totalEtb = useMemo(
    () => sumAmounts(approvedTasks.map((t) => t.rateEtb)),
    [approvedTasks]
  );

  const byClient = useMemo(() => {
    const map = new Map<string, HydratedPayrollClientGroup>();
    approvedTasks.forEach((t) => {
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
  }, [approvedTasks]);

  const approvedCount = approvedTasks.length;

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return approvedTasks;
    return approvedTasks.filter(
      (item) =>
        safeString(item.title).toLowerCase().includes(q) ||
        safeString(item.companyName).toLowerCase().includes(q) ||
        safeString(item.serviceName).toLowerCase().includes(q) ||
        safeString(item.tierName).toLowerCase().includes(q)
    );
  }, [approvedTasks, searchTerm]);

  const cleanCycleMessage =
    hydratedPayroll.message &&
    !/\bUSD\b/i.test(hydratedPayroll.message) &&
    !/1\s*USD/i.test(hydratedPayroll.message)
      ? hydratedPayroll.message
      : null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
              Compensation &amp; ETB Payout Ledger
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-bold">
              <Calendar className="w-3 h-3" />
              {formatPeriodLabel(selectedYear, selectedMonth)}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            My Earnings
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Track your active monthly payable balance (resetting to 0.00 ETB each new cycle) separately from settled PAID history.
          </p>
          {cleanCycleMessage && (
            <p className="text-[11px] font-semibold text-brand-primary dark:text-brand-accent mt-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{cleanCycleMessage}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            aria-label="Select Month"
            className="h-11 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-bold text-text-primary outline-none cursor-pointer"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            aria-label="Select Year"
            className="h-11 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-mono font-bold text-text-primary outline-none cursor-pointer"
          >
            {[selectedYear - 1, selectedYear, selectedYear + 1].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void refreshWorkspace(true)}
            disabled={isRefreshing}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 ${
                isRefreshing ? "animate-spin text-brand-accent" : ""
              }`}
            />
            <span>Refresh Earnings</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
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

      {/* Hero Payout KPI Cards (Pure ETB) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="relative overflow-hidden bg-gradient-to-br from-[#0B3B24] via-[#0B3B24] to-[#08101A] rounded-2xl border border-[#8CC63F]/30 p-6 text-white shadow-lg">
          <div className="absolute -right-8 -top-8 w-36 h-36 bg-[#8CC63F]/15 rounded-full blur-2xl pointer-events-none" />
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-300">
              Current Month Payable
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#8CC63F]/20 text-[#8CC63F] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold font-mono text-[#8CC63F] tracking-tight">
            {loading ? (
              <div className="h-9 w-36 bg-white/10 animate-pulse rounded" />
            ) : (
              formatETB(totalEtb)
            )}
          </div>
          <p className="text-[11px] text-gray-300 mt-1.5">
            {approvedCount} pending approved deliverable(s) in{" "}
            {formatPeriodLabel(selectedYear, selectedMonth)}
          </p>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Paid History ({formatPeriodLabel(selectedYear, selectedMonth)})
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 tracking-tight">
            {loading ? (
              <div className="h-9 w-28 bg-border-subtle animate-pulse rounded" />
            ) : (
              formatETB(paidHistoryTotalEtb)
            )}
          </div>
          <p className="text-[11px] text-gray-400 mt-1.5">
            {paidHistoryTasks.length} settled deliverable(s) marked PAID
          </p>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Client Accounts
            </span>
            <div className="w-9 h-9 rounded-xl bg-brand-primary/10 text-brand-accent flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-text-primary tracking-tight">
            {loading ? (
              <div className="h-9 w-16 bg-border-subtle animate-pulse rounded" />
            ) : (
              <AnimatedCounter value={byClient.length} />
            )}
          </div>
          <p className="text-[11px] text-gray-400 mt-1.5">
            Client brands represented in {formatPeriodLabel(selectedYear, selectedMonth)}
          </p>
        </div>
      </div>

      {/* Settled / Paid History List */}
      {paidHistoryTasks.length > 0 && (
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-text-primary tracking-tight">
                Paid History ({formatPeriodLabel(selectedYear, selectedMonth)})
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Settled deliverables from closed payroll cycles.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#0B3B24] text-[#8CC63F]">
              PAID
            </span>
          </div>
          <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-app overflow-hidden">
            {paidHistoryTasks.map((t) => (
              <div
                key={t.id}
                onClick={() => openDetailsDrawer({ task: t, taskId: t.id })}
                className="p-3.5 flex items-center justify-between gap-3 text-xs cursor-pointer hover:bg-border-subtle/20"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-text-primary truncate">
                    {safeString(t.title, "—")}
                  </p>
                  <p className="text-[11px] text-gray-400 truncate">
                    {companiesMap[t.companyId]?.companyName || "Client"} •{" "}
                    {safeDate(t.approvedAt || t.updatedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0B3B24] text-[#8CC63F]">
                    PAID
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {formatETB(t.rateLockedEtb ?? t.rateLockedUsd ?? 0)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Breakdown by Client Account */}
      {byClient.length > 0 && (
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight">
                Earnings by Client Account
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Inspect approved deliverables grouped by each client company.
              </p>
            </div>
            <span className="text-[11px] font-mono font-bold text-gray-400">
              {byClient.length}{" "}
              {byClient.length === 1 ? "client" : "clients"} in cycle
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {byClient.map((client, idx) => (
              <div
                key={client.companyId || `${client.companyName}-${idx}`}
                onClick={() => setSelectedClientGroup(client)}
                className="p-4 rounded-xl bg-bg-app border border-border-subtle hover:border-brand-accent/40 transition-all cursor-pointer flex items-center justify-between gap-3 group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-brand-primary/10 text-brand-primary dark:text-brand-accent flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-text-primary group-hover:text-brand-accent transition-colors truncate">
                      {client.companyName}
                    </p>
                    <p className="text-[11px] text-gray-400">
                      {client.tasks.length}{" "}
                      {client.tasks.length === 1 ? "deliverable" : "deliverables"}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <p className="text-sm font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatEtb(client.totalEtb)}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedClientGroup(client);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 hover:text-brand-accent transition-colors cursor-pointer"
                  >
                    <span>Details</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Itemized Approved Deliverables Ledger */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden transition-colors">
        <div className="p-5 sm:p-6 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-text-primary tracking-tight">
              Approved Deliverables in Cycle
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Every approved task contributing to your active ETB payout balance.
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search task, client, service, or tier..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs sm:text-sm text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400"
            />
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden lg:block w-full max-w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-bg-surface border-b border-border-subtle">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="py-3.5 px-3.5 xl:px-5">Deliverable &amp; Client</th>
                <th className="py-3.5 px-3.5 xl:px-5">Service Department &amp; Tier</th>
                <th className="py-3.5 px-3.5 xl:px-5">Approved</th>
                <th className="py-3.5 px-3.5 xl:px-5 text-right">Locked Payout (ETB)</th>
                <th className="py-3.5 px-3.5 xl:px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center text-gray-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-brand-accent" />
                      <span>Synchronizing current ETB cycle...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center text-gray-400">
                    <div className="max-w-sm mx-auto space-y-2">
                      <Wallet className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                      <p className="text-sm font-semibold text-text-primary">
                        No approved deliverables in cycle
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {searchTerm
                          ? "No matching deliverables found for your search filter."
                          : "Once an administrator approves your submitted deliverable, its locked ETB payout appears here automatically."}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredTasks.map((item, idx) => (
                  <tr
                    key={item.taskId || `${item.title}-${idx}`}
                    onClick={() =>
                      openDetailsDrawer({
                        task: item.parentTask || null,
                        taskId: item.taskId,
                        payrollItem: item,
                        cycleLabel: hydratedPayroll.periodLabel,
                      })
                    }
                    className="hover:bg-border-subtle/25 transition-colors group cursor-pointer"
                  >
                    <td className="py-3 px-3.5 xl:px-5">
                      <p className="font-bold text-text-primary group-hover:text-brand-accent transition-colors text-sm truncate max-w-xs">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-gray-400 flex items-center gap-1 mt-0.5 truncate">
                        <Building2 className="w-3 h-3 shrink-0" />
                        <span className="truncate">{item.companyName}</span>
                      </p>
                    </td>

                    <td className="py-3 px-3.5 xl:px-5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.serviceName !== "—" && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${item.assetProfile.badgeClass}`}
                          >
                            {item.serviceName}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-bg-app border border-border-subtle text-text-primary">
                          <Layers className="w-3 h-3 text-brand-accent" />
                          <span>{item.tierName}</span>
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap text-gray-500 dark:text-gray-400 font-mono text-[11px]">
                      {item.approvedAt ? (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 opacity-70" />
                          {safeDate(item.approvedAt)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>

                    <td className="py-3 px-3.5 xl:px-5 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs">
                        <Banknote className="w-3.5 h-3.5" />
                        <span>{formatEtb(item.rateEtb)}</span>
                      </span>
                    </td>

                    <td
                      className="py-3 px-3.5 xl:px-5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          openDetailsDrawer({
                            task: item.parentTask || null,
                            taskId: item.taskId,
                            payrollItem: item,
                            cycleLabel: hydratedPayroll.periodLabel,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-brand-accent transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Card Stack */}
        <div className="lg:hidden divide-y divide-border-subtle">
          {loading ? (
            <div className="p-8 text-center text-gray-400">
              <RefreshCw className="w-5 h-5 animate-spin text-brand-accent mx-auto mb-2" />
              <p className="text-xs">Synchronizing earnings...</p>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="p-8 text-center text-gray-400 space-y-2">
              <Wallet className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600" />
              <p className="text-xs font-semibold text-text-primary">
                No approved deliverables in cycle
              </p>
            </div>
          ) : (
            filteredTasks.map((item, idx) => (
              <div
                key={item.taskId || `${item.title}-${idx}`}
                onClick={() =>
                  openDetailsDrawer({
                    task: item.parentTask || null,
                    taskId: item.taskId,
                    payrollItem: item,
                    cycleLabel: hydratedPayroll.periodLabel,
                  })
                }
                className="p-4 sm:p-5 space-y-3 hover:bg-border-subtle/20 cursor-pointer transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-brand-primary dark:text-brand-accent truncate">
                      {item.companyName}
                    </p>
                    <h3 className="font-bold text-text-primary text-sm truncate mt-0.5">
                      {item.title}
                    </h3>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs">
                      <Banknote className="w-3.5 h-3.5" />
                      <span>{formatEtb(item.rateEtb)}</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t border-border-subtle/50">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.serviceName !== "—" && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${item.assetProfile.badgeClass}`}
                      >
                        {item.serviceName}
                      </span>
                    )}
                    <span className="text-gray-500 dark:text-gray-400 font-semibold">
                      {item.tierName}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {item.approvedAt && (
                      <span className="font-mono text-gray-400">
                        {safeDate(item.approvedAt)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDetailsDrawer({
                          task: item.parentTask || null,
                          taskId: item.taskId,
                          payrollItem: item,
                          cycleLabel: hydratedPayroll.periodLabel,
                        });
                      }}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-xs font-semibold text-text-primary hover:text-brand-accent inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Client Account Breakdown Drawer */}
      <SlidingDrawer
        isOpen={Boolean(selectedClientGroup)}
        onClose={() => setSelectedClientGroup(null)}
        title={selectedClientGroup?.companyName || "Client Earnings Breakdown"}
        subtitle={`${selectedClientGroup?.tasks.length ?? 0} approved ${
          selectedClientGroup?.tasks.length === 1
            ? "deliverable"
            : "deliverables"
        } • ${formatEtb(selectedClientGroup?.totalEtb ?? 0)}`}
      >
        {selectedClientGroup && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-gradient-to-br from-[#0B3B24] to-[#08101A] text-white flex items-center justify-between gap-4 border border-[#8CC63F]/25">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-300">
                  Client Subtotal
                </p>
                <p className="text-xl font-extrabold font-mono text-[#8CC63F] mt-0.5">
                  {formatEtb(selectedClientGroup.totalEtb)}
                </p>
              </div>
              <div className="text-right text-xs text-gray-300">
                <p className="font-bold text-white">
                  {selectedClientGroup.tasks.length}{" "}
                  {selectedClientGroup.tasks.length === 1
                    ? "Deliverable"
                    : "Deliverables"}
                </p>
                {hydratedPayroll.periodLabel && (
                  <p className="text-[11px] opacity-80">
                    {hydratedPayroll.periodLabel}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {selectedClientGroup.tasks.map((task, idx) => (
                <div
                  key={task.taskId || `${task.title}-${idx}`}
                  className="p-4 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-bold text-text-primary truncate">
                      {task.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {task.serviceName !== "—" && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${task.assetProfile.badgeClass}`}
                        >
                          {task.serviceName}
                        </span>
                      )}
                      <span className="text-gray-500 dark:text-gray-400">
                        {task.tierName}
                      </span>
                      {task.approvedAt && (
                        <span className="text-gray-400 font-mono">
                          • {safeDate(task.approvedAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-1.5">
                    <p className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400">
                      {formatEtb(task.rateEtb)}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClientGroup(null);
                        openDetailsDrawer({
                          task: task.parentTask || null,
                          taskId: task.taskId,
                          payrollItem: task,
                          cycleLabel: hydratedPayroll.periodLabel,
                        });
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-accent hover:underline cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </SlidingDrawer>
    </div>
  );
}

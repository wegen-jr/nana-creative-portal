"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Wallet,
  DollarSign,
  TrendingUp,
  RefreshCw,
  Building2,
  FileCheck,
  AlertCircle,
} from "lucide-react";
import {
  CurrentPayrollCycleResponse,
  PayrollTaskItem,
} from "@/types/api.types";
import payrollService from "@/services/payrollService";
import { useToast } from "@/contexts/ToastContext";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import {
  extractErrorMessage,
  safeDate,
  safeNumber,
  safeString,
} from "@/utils/apiHelpers";

export default function MyEarningsPage() {
  const toast = useToast();
  const mountedRef = useRef(true);

  const [currentPayroll, setCurrentPayroll] =
    useState<CurrentPayrollCycleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [etbInput, setEtbInput] = useState<string>("130");
  const [appliedEtbRate, setAppliedEtbRate] = useState<number>(130);

  useEffect(() => {
    const parsed = parseFloat(etbInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    const timer = setTimeout(() => {
      setAppliedEtbRate(parsed);
    }, 500);

    return () => clearTimeout(timer);
  }, [etbInput]);

  const fetchEarnings = useCallback(
    async (rate: number, showRefreshToast = false) => {
      setLoadError(null);
      const results = await Promise.allSettled([
        payrollService.getCurrentCycle(rate),
      ]);

      if (!mountedRef.current) return;

      const currentRes = results[0];
      if (currentRes.status === "rejected") {
        const msg = extractErrorMessage(
          currentRes.reason,
          "Unable to load your current earnings cycle."
        );
        setLoadError(msg);
        toast.error(msg);
      } else {
        setCurrentPayroll(currentRes.value);
        if (showRefreshToast) {
          toast.success("Earnings summary updated");
        }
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
        void fetchEarnings(appliedEtbRate, false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [appliedEtbRate, fetchEarnings]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    void fetchEarnings(appliedEtbRate, true);
  };

  const clientGroups = useMemo(
    () =>
      Array.isArray(currentPayroll?.byClient) ? currentPayroll.byClient : [],
    [currentPayroll]
  );

  const staffGroups = useMemo(
    () => (Array.isArray(currentPayroll?.byStaff) ? currentPayroll.byStaff : []),
    [currentPayroll]
  );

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
              10th-of-Month Cycle Earnings
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            My Earnings
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Live payout summary from your approved deliverables in the current open billing cycle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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
            className="min-h-[44px] p-3 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            title="Refresh earnings"
          >
            <RefreshCw
              className={`w-4 h-4 ${
                isRefreshing ? "animate-spin text-brand-accent" : ""
              }`}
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

      {currentPayroll?.message && (
        <div className="p-4 rounded-2xl bg-bg-surface border border-border-subtle shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-accent flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block font-mono">
              Current Cycle Notice
            </span>
            <p className="text-xs sm:text-sm font-semibold text-text-primary leading-relaxed break-words">
              {currentPayroll.message}
            </p>
          </div>
        </div>
      )}

      {/* Earnings KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Accrued Payout (USD)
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

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex items-center justify-between">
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
              Rate: 1 USD = {appliedEtbRate} ETB
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-brand-primary text-brand-accent flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex items-center justify-between">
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
              Signed off for payout
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-bg-app border border-border-subtle text-brand-accent flex items-center justify-center shrink-0">
            <FileCheck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Client Breakdown */}
      {clientGroups.length > 0 && (
        <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
            <div>
              <h2 className="text-base font-bold text-text-primary tracking-tight">
                Earnings by Client Account
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Approved deliverables grouped by client.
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
                    Subtotal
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

      {/* Itemized Approved Tasks */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden">
        <div className="p-6 border-b border-border-subtle flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-text-primary tracking-tight">
              Approved Deliverables in Cycle
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Each approved task with its locked payout rate.
            </p>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-border-subtle bg-bg-surface">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="py-4 px-6">Deliverable Title</th>
                <th className="py-4 px-6">Client Company</th>
                <th className="py-4 px-6">Approved Date</th>
                <th className="py-4 px-6">Rate (USD)</th>
                <th className="py-4 px-6 text-right">Equivalent (ETB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center text-gray-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-brand-accent" />
                      <span>Loading live earnings...</span>
                    </div>
                  </td>
                </tr>
              ) : itemizedTasks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center text-gray-400">
                    <div className="max-w-sm mx-auto space-y-2">
                      <Wallet className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                      <p className="text-sm font-semibold text-text-primary">
                        No approved deliverables in the active cycle yet
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        As soon as your submitted work is approved by an administrator, its locked payout appears here.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                itemizedTasks.map((item, idx) => {
                  const rateUsd = safeNumber(item.rateUsd, 0);
                  const rateEtb = safeNumber(
                    item.rateEtb,
                    rateUsd * appliedEtbRate
                  );
                  return (
                    <tr
                      key={item.taskId || `${item.title}-${idx}`}
                      className="hover:bg-border-subtle/20 transition-colors"
                    >
                      <td className="py-4 px-6 font-bold text-text-primary text-sm">
                        {safeString(item.title, "Approved Deliverable")}
                      </td>
                      <td className="py-4 px-6 text-gray-600 dark:text-gray-300 font-medium">
                        {safeString(item.companyName, "Client Account")}
                      </td>
                      <td className="py-4 px-6 font-mono text-gray-500 dark:text-gray-400">
                        {safeDate(item.approvedAt)}
                      </td>
                      <td className="py-4 px-6 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        ${rateUsd.toFixed(2)}
                      </td>
                      <td className="py-4 px-6 text-right font-mono font-bold text-text-primary">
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
          {loading ? (
            <div className="p-8 text-center text-gray-400">
              <RefreshCw className="w-5 h-5 animate-spin text-brand-accent mx-auto mb-2" />
              <p className="text-xs">Loading live earnings...</p>
            </div>
          ) : itemizedTasks.length === 0 ? (
            <div className="p-8 text-center text-gray-400 space-y-2">
              <Wallet className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600" />
              <p className="text-xs font-semibold text-text-primary">
                No approved deliverables in the active cycle yet
              </p>
            </div>
          ) : (
            itemizedTasks.map((item, idx) => {
              const rateUsd = safeNumber(item.rateUsd, 0);
              const rateEtb = safeNumber(
                item.rateEtb,
                rateUsd * appliedEtbRate
              );
              return (
                <div
                  key={item.taskId || `${item.title}-${idx}`}
                  className="p-4 sm:p-5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-text-primary text-sm truncate">
                      {safeString(item.title, "Approved Deliverable")}
                    </p>
                    <p className="text-xs text-gray-400 truncate mt-0.5">
                      {safeString(item.companyName, "Client Account")} •{" "}
                      {safeDate(item.approvedAt)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 block">
                      ${rateUsd.toFixed(2)} USD
                    </span>
                    <span className="font-mono text-[10px] text-gray-400 block">
                      {rateEtb.toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })}{" "}
                      ETB
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

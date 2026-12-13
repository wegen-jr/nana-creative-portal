
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  RefreshCw,
  Building2,
  FileCheck,
  Users,
  Layers,
  CheckCircle2,
  Clock,
  History,
  X,
  ChevronRight,
  AlertCircle,
  CalendarDays,
} from "lucide-react";

import payrollService, {
  CurrentPayrollResponse,
  PayrollStaffSummary,
  PayrollTask,
} from "@/services/payrollService";

import { useToast } from "@/contexts/ToastContext";
import {
  extractErrorMessage,
  formatEtb,
  safeDate,
} from "@/utils/apiHelpers";

type Tab = "current" | "history" | "paid";

type UnknownRecord = Record<string, unknown>;

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function currentPeriod() {
  return localDateString().slice(0, 7);
}

function getString(
  record: UnknownRecord,
  ...keys: string[]
): string {
  for (const key of keys) {
    const value = record[key];

    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value);
    }
  }

  return "—";
}

function getAmount(record: UnknownRecord): number {
  const candidates = [
    record.totalEtb,
    record.subtotalEtb,
    record.etbRate,
    record.amount,
    record.total,
  ];

  for (const value of candidates) {
    const number = Number(value);

    if (Number.isFinite(number)) return number;
  }

  return 0;
}

export default function PayrollPage() {
  const toast = useToast();

  const [payroll, setPayroll] =
    useState<CurrentPayrollResponse | null>(null);

  const [history, setHistory] = useState<UnknownRecord[]>([]);
  const [paidTasks, setPaidTasks] = useState<UnknownRecord[]>([]);

  const [activeTab, setActiveTab] = useState<Tab>("current");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [closing, setClosing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedCreator, setSelectedCreator] =
    useState<PayrollStaffSummary | null>(null);

  const [selectedCycle, setSelectedCycle] =
    useState<UnknownRecord | null>(null);

  const [periodLabel, setPeriodLabel] = useState(currentPeriod());
  const [paidOn, setPaidOn] = useState(localDateString());

  const [showCloseDialog, setShowCloseDialog] = useState(false);

  const fetchPayrollData = useCallback(
    async (showSuccess = false) => {
      setLoadError(null);

      try {
        const [currentResult, historyResult, paidResult] =
          await Promise.allSettled([
            payrollService.getCurrentPayroll(),
            payrollService.getPayrollHistory(),
            payrollService.getPaidTasks(),
          ]);

        if (currentResult.status === "fulfilled") {
          setPayroll(currentResult.value);
        } else {
          throw currentResult.reason;
        }

        if (historyResult.status === "fulfilled") {
          setHistory(historyResult.value);
        }

        if (paidResult.status === "fulfilled") {
          setPaidTasks(paidResult.value);
        }

        if (showSuccess) {
          toast.success("Payroll data refreshed.");
        }
      } catch (error) {
        const message = extractErrorMessage(
          error,
          "Failed to load payroll data."
        );

        setLoadError(message);
        toast.error(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void fetchPayrollData();
  }, [fetchPayrollData]);

  const tasksByCreator = useMemo(() => {
    const grouped = new Map<string, PayrollTask[]>();

    (payroll?.tasks ?? []).forEach((task) => {
      const id = task.assignedToId;

      if (!id) return;

      const existing = grouped.get(id) ?? [];
      existing.push(task);
      grouped.set(id, existing);
    });

    return grouped;
  }, [payroll]);

  const tasksByCompany = useMemo(() => {
    const grouped = new Map<string, PayrollTask[]>();

    (payroll?.tasks ?? []).forEach((task) => {
      const id = task.companyId || "unknown";

      const existing = grouped.get(id) ?? [];
      existing.push(task);
      grouped.set(id, existing);
    });

    return grouped;
  }, [payroll]);

  const creatorTasks = selectedCreator
    ? tasksByCreator.get(selectedCreator.userId) ?? []
    : [];

  const openCloseDialog = (creator: PayrollStaffSummary) => {
    setSelectedCreator(creator);
    setPeriodLabel(currentPeriod());
    setPaidOn(localDateString());
    setShowCloseDialog(true);
  };

  const closePayroll = async () => {
    if (!selectedCreator) return;

    if (!periodLabel.match(/^\d{4}-\d{2}$/)) {
      toast.error("Period must use YYYY-MM format.");
      return;
    }

    if (!paidOn) {
      toast.error("Select the payment date.");
      return;
    }

    const amount = Number(selectedCreator.subtotalEtb);

    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Invalid payroll payment amount.");
      return;
    }

    setClosing(true);

    try {
      await payrollService.closePayroll({
        userId: selectedCreator.userId,
        periodLabel,
        paidOn,

        // As agreed: this is the total payment amount for this creator.
        etbRate: amount,
      });

      toast.success(
        `Payroll closed for ${selectedCreator.name}: ${formatEtb(amount)}`
      );

      setShowCloseDialog(false);
      setSelectedCreator(null);

      await fetchPayrollData();
    } catch (error) {
      toast.error(
        extractErrorMessage(error, "Failed to close payroll.")
      );
    } finally {
      setClosing(false);
    }
  };

  const refresh = () => {
    setRefreshing(true);
    void fetchPayrollData(true);
  };

  const openCycle = async (id: string) => {
    try {
      const cycle = await payrollService.getPayrollCycle(id);
      setSelectedCycle(cycle);
    } catch (error) {
      toast.error(
        extractErrorMessage(error, "Could not load payroll details.")
      );
    }
  };

  const creators = payroll?.byStaff ?? [];
  const companies = payroll?.byCompany ?? [];
  const tasks = payroll?.tasks ?? [];

  return (
    <div className="max-w-7xl mx-auto space-y-6">

      {/* Header */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2.5 h-2.5 rounded-full bg-brand-accent" />
              <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
                Finance Management
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
              Payroll Management
            </h1>

            <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 max-w-xl">
              Review outstanding approved tasks, record creator payments,
              and inspect previous payroll cycles.
            </p>
          </div>

          <button
            type="button"
            onClick={refresh}
            disabled={refreshing || loading}
            className="min-h-[42px] px-4 rounded-xl bg-brand-primary text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-600 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {loadError}
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        <SummaryCard
          title="Outstanding Tasks"
          value={loading ? "—" : String(payroll?.totalTasks ?? 0)}
          subtitle="Approved and unpaid"
          icon={<FileCheck className="w-6 h-6" />}
        />

        <SummaryCard
          title="Outstanding Payroll"
          value={loading ? "—" : formatEtb(payroll?.totalEtb ?? 0)}
          subtitle="Total amount owed"
          icon={<Banknote className="w-6 h-6" />}
          green
        />

        <SummaryCard
          title="Creators"
          value={loading ? "—" : String(creators.length)}
          subtitle="With outstanding payroll"
          icon={<Users className="w-6 h-6" />}
        />

        <SummaryCard
          title="Companies"
          value={loading ? "—" : String(companies.length)}
          subtitle="With approved tasks"
          icon={<Building2 className="w-6 h-6" />}
        />

      </div>

      {/* Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3">
        <TabButton
          active={activeTab === "current"}
          onClick={() => setActiveTab("current")}
          icon={<Clock className="w-4 h-4" />}
        >
          Current Payroll
        </TabButton>

        <TabButton
          active={activeTab === "history"}
          onClick={() => setActiveTab("history")}
          icon={<History className="w-4 h-4" />}
        >
          Payroll History
        </TabButton>

        <TabButton
          active={activeTab === "paid"}
          onClick={() => setActiveTab("paid")}
          icon={<CheckCircle2 className="w-4 h-4" />}
        >
          Paid Tasks
        </TabButton>
      </div>

      {/* CURRENT PAYROLL */}
      {activeTab === "current" && (
        <div className="space-y-6">

          {/* Creator breakdown */}
          <section className="bg-bg-surface rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <h2 className="text-base font-bold text-text-primary">
                  Creator Payroll
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  Outstanding compensation grouped by creator.
                </p>
              </div>

              <span className="text-xs text-gray-400">
                {creators.length} creators
              </span>
            </div>

            {loading ? (
              <LoadingMessage />
            ) : creators.length === 0 ? (
              <EmptyMessage message="There are no outstanding approved tasks." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {creators.map((creator) => {
                  const initials = creator.name
                    .split(/\s+/)
                    .filter(Boolean)
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();

                  return (
                    <div
                      key={creator.userId}
                      className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-brand-primary text-brand-accent font-bold text-xs flex items-center justify-center">
                          {initials || "CR"}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-text-primary text-sm truncate">
                            {creator.name}
                          </p>
                          <p className="text-[11px] text-gray-400">
                            {creator.taskCount} outstanding tasks
                          </p>
                        </div>

                        <span className="text-[10px] font-bold rounded-full px-2.5 py-1 bg-amber-500/10 text-amber-600">
                          UNPAID
                        </span>
                      </div>

                      <div className="border-t border-border-subtle pt-3 flex items-end justify-between gap-3">
                        <div>
                          <p className="text-[10px] text-gray-400 uppercase">
                            Total owed
                          </p>
                          <p className="text-lg font-bold font-mono text-emerald-600">
                            {formatEtb(creator.subtotalEtb)}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCreator(creator)}
                            className="text-[11px] font-semibold text-brand-primary dark:text-brand-accent inline-flex items-center gap-1"
                          >
                            View tasks <ChevronRight className="w-3 h-3" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openCloseDialog(creator)}
                            className="px-3 py-2 rounded-lg bg-brand-primary text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Close Payroll
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Company breakdown */}
          <section className="bg-bg-surface rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-4">
            <div className="border-b border-border-subtle pb-4">
              <h2 className="text-base font-bold text-text-primary">
                Company Breakdown
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Outstanding task compensation grouped by company.
              </p>
            </div>

            {companies.length === 0 ? (
              <EmptyMessage message="No company breakdown available." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {companies.map((company) => (
                  <div
                    key={company.companyId}
                    className="p-4 rounded-xl bg-bg-app border border-border-subtle"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-accent flex items-center justify-center">
                        <Building2 className="w-5 h-5" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-text-primary text-sm truncate">
                          {company.companyName}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {company.taskCount} outstanding tasks
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-border-subtle mt-3 pt-3 flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 uppercase">
                        Total value
                      </span>
                      <span className="text-sm font-bold font-mono text-emerald-600">
                        {formatEtb(company.subtotalEtb)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Task details */}
          <section className="bg-bg-surface rounded-2xl border border-border-subtle overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-border-subtle flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-text-primary">
                  Outstanding Task Details
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  Individual approved tasks awaiting payroll closure.
                </p>
              </div>

              <span className="text-xs text-gray-400">
                {tasks.length} tasks
              </span>
            </div>

            {tasks.length === 0 ? (
              <EmptyMessage message="No outstanding tasks." />
            ) : (
              <div className="divide-y divide-border-subtle">
                {tasks.map((task) => (
                  <TaskRow key={task.id} task={task} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* PAYROLL HISTORY */}
      {activeTab === "history" && (
        <section className="bg-bg-surface rounded-2xl border border-border-subtle overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-border-subtle">
            <h2 className="text-base font-bold text-text-primary">
              Payroll History
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Previously closed payroll cycles.
            </p>
          </div>

          {history.length === 0 ? (
            <EmptyMessage message="No closed payroll cycles found." />
          ) : (
            <div className="divide-y divide-border-subtle">
              {history.map((cycle, index) => {
                const id = getString(cycle, "id", "payrollCycleId");

                return (
                  <button
                    key={id !== "—" ? id : index}
                    type="button"
                    onClick={() => id !== "—" && void openCycle(id)}
                    className="w-full text-left p-4 flex flex-wrap items-center gap-3 hover:bg-border-subtle/20"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-text-primary">
                        {getString(cycle, "periodLabel", "period")}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        {getString(cycle, "name", "userName", "staffName")}
                        {" · "}
                        {getString(cycle, "paidOn", "closedAt", "createdAt")}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="font-mono font-bold text-emerald-600 text-sm">
                        {formatEtb(getAmount(cycle))}
                      </p>
                      <p className="text-[10px] text-gray-400">
                        Closed payroll
                      </p>
                    </div>

                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* PAID TASKS */}
      {activeTab === "paid" && (
        <section className="bg-bg-surface rounded-2xl border border-border-subtle overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-border-subtle">
            <h2 className="text-base font-bold text-text-primary">
              Paid Task History
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Tasks already included in a closed payroll cycle.
            </p>
          </div>

          {paidTasks.length === 0 ? (
            <EmptyMessage message="No paid tasks found." />
          ) : (
            <div className="divide-y divide-border-subtle">
              {paidTasks.map((task, index) => (
                <div
                  key={getString(task, "id") !== "—"
                    ? getString(task, "id")
                    : index}
                  className="p-4 flex items-center gap-3"
                >
                  <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm text-text-primary truncate">
                      {getString(task, "title", "taskTitle", "code")}
                    </p>
                    <p className="text-[11px] text-gray-400 truncate">
                      {getString(task, "companyName")}
                      {" · "}
                      {getString(task, "staffName", "assignedToName")}
                      {" · Paid "}
                      {getString(task, "paidAt")}
                    </p>
                  </div>

                  <span className="font-mono font-bold text-sm text-emerald-600 whitespace-nowrap">
                    {formatEtb(
                      Number(
                        task.rateEtbSnapshot ??
                        task.rateEtb ??
                        task.amount ??
                        0
                      )
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Creator task drawer */}
      {selectedCreator && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close creator details"
            onClick={() => setSelectedCreator(null)}
            className="absolute inset-0 bg-black/50"
          />

          <div className="relative w-full max-w-lg h-full bg-bg-surface shadow-2xl overflow-y-auto">
            <div className="sticky top-0 bg-bg-surface border-b border-border-subtle p-5 flex items-center justify-between z-10">
              <div>
                <h2 className="font-bold text-lg text-text-primary">
                  {selectedCreator.name}
                </h2>
                <p className="text-xs text-gray-500">
                  {creatorTasks.length} outstanding tasks
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCreator(null)}
                className="w-9 h-9 rounded-lg hover:bg-border-subtle flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
                <p className="text-[10px] uppercase font-bold text-gray-400">
                  Total outstanding
                </p>
                <p className="text-2xl font-bold font-mono text-emerald-600 mt-1">
                  {formatEtb(selectedCreator.subtotalEtb)}
                </p>
              </div>

              {creatorTasks.map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}

              <button
                type="button"
                onClick={() => openCloseDialog(selectedCreator)}
                className="w-full min-h-[46px] rounded-xl bg-brand-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Close This Creator's Payroll
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close payroll confirmation */}
      {showCloseDialog && selectedCreator && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close confirmation"
            onClick={() => !closing && setShowCloseDialog(false)}
            className="absolute inset-0 bg-black/60"
          />

          <div className="relative w-full max-w-md bg-bg-surface border border-border-subtle rounded-2xl shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-text-primary">
                  Close Payroll
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  Confirm the payroll record for this creator.
                </p>
              </div>

              <button
                type="button"
                disabled={closing}
                onClick={() => setShowCloseDialog(false)}
                className="w-8 h-8 rounded-lg hover:bg-border-subtle flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-bg-app border border-border-subtle p-4 space-y-3">
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-gray-500">Creator</span>
                <span className="font-semibold text-text-primary">
                  {selectedCreator.name}
                </span>
              </div>

              <div className="flex justify-between gap-3 text-sm">
                <span className="text-gray-500">Outstanding tasks</span>
                <span className="font-semibold text-text-primary">
                  {selectedCreator.taskCount}
                </span>
              </div>

              <div className="flex justify-between gap-3 text-sm">
                <span className="text-gray-500">Total payment</span>
                <span className="font-bold font-mono text-emerald-600">
                  {formatEtb(selectedCreator.subtotalEtb)}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1.5">
                  Payroll Period
                </label>

                <input
                  type="month"
                  value={periodLabel}
                  onChange={(event) => setPeriodLabel(event.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-text-primary mb-1.5">
                  Payment Date
                </label>

                <input
                  type="date"
                  value={paidOn}
                  onChange={(event) => setPaidOn(event.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary"
                />
              </div>
            </div>

            <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-3 text-xs text-amber-700 dark:text-amber-400">
              Closing payroll records these approved tasks as paid in the
              backend. This action should only be confirmed after the
              payment has actually been made.
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={closing}
                onClick={() => setShowCloseDialog(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-border-subtle text-sm font-semibold text-text-primary disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={closing}
                onClick={() => void closePayroll()}
                className="flex-1 min-h-[44px] rounded-xl bg-brand-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {closing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Closing...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Confirm Payment
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payroll cycle details */}
      {selectedCycle && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close cycle details"
            onClick={() => setSelectedCycle(null)}
            className="absolute inset-0 bg-black/60"
          />

          <div className="relative w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-bg-surface border border-border-subtle rounded-2xl shadow-2xl">
            <div className="sticky top-0 bg-bg-surface border-b border-border-subtle p-5 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-lg text-text-primary">
                  Payroll Cycle Details
                </h2>
                <p className="text-xs text-gray-500">
                  {getString(selectedCycle, "periodLabel")}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCycle(null)}
                className="w-9 h-9 rounded-lg hover:bg-border-subtle flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
                  <p className="text-[10px] uppercase text-gray-400">
                    Total ETB
                  </p>
                  <p className="font-bold font-mono text-emerald-600 mt-1">
                    {formatEtb(getAmount(selectedCycle))}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
                  <p className="text-[10px] uppercase text-gray-400">
                    Paid On
                  </p>
                  <p className="font-semibold text-text-primary mt-1 text-sm">
                    {getString(selectedCycle, "paidOn", "closedAt")}
                  </p>
                </div>
              </div>

              <h3 className="font-bold text-sm text-text-primary">
                Included Tasks
              </h3>

              {Array.isArray(selectedCycle.tasks) &&
              selectedCycle.tasks.length > 0 ? (
                (selectedCycle.tasks as UnknownRecord[]).map(
                  (task, index) => (
                    <div
                      key={getString(task, "id") !== "—"
                        ? getString(task, "id")
                        : index}
                      className="p-3 rounded-xl border border-border-subtle flex justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-text-primary truncate">
                          {getString(task, "title", "code")}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          {getString(task, "code")}
                        </p>
                      </div>

                      <span className="font-mono font-bold text-sm text-emerald-600 whitespace-nowrap">
                        {formatEtb(
                          Number(
                            task.rateEtbSnapshot ??
                            task.rateEtb ??
                            task.amount ??
                            0
                          )
                        )}
                      </span>
                    </div>
                  )
                )
              ) : (
                <EmptyMessage message="No task details were included in this response." />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Reusable UI ---------------- */

function SummaryCard({
  title,
  value,
  subtitle,
  icon,
  green = false,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  green?: boolean;
}) {
  return (
    <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex items-center justify-between gap-3">
      <div className="min-w-0">
        <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
          {title}
        </span>
        <div
          className={`text-xl sm:text-2xl font-extrabold mt-1 font-mono ${
            green ? "text-emerald-600" : "text-text-primary"
          }`}
        >
          {value}
        </div>
        <p className="text-[11px] text-gray-400 mt-1">{subtitle}</p>
      </div>

      <div className="w-12 h-12 rounded-xl bg-brand-primary/10 text-brand-accent flex items-center justify-center shrink-0">
        {icon}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors ${
        active
          ? "bg-brand-primary text-white"
          : "bg-bg-surface border border-border-subtle text-gray-500 hover:text-text-primary"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function TaskRow({ task }: { task: PayrollTask }) {
  const amount = Number(task.rateEtbSnapshot ?? 0);

  return (
    <div className="p-4 flex items-center gap-3 hover:bg-border-subtle/20">
      <div className="w-9 h-9 rounded-lg bg-brand-primary/10 text-brand-accent flex items-center justify-center shrink-0">
        <Layers className="w-4 h-4" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="font-bold text-sm text-text-primary truncate">
          {task.title}
        </p>

        <p className="text-[11px] text-gray-400 truncate">
          {task.code || task.id}
          {" · "}
          {task.company?.companyName || "Unknown company"}
          {" · "}
          {task.assignedTo?.name || "Unknown creator"}
        </p>

        <p className="text-[10px] text-gray-400 mt-0.5">
          Approved {task.approvedAt ? safeDate(task.approvedAt) : "—"}
        </p>
      </div>

      <div className="text-right shrink-0">
        <p className="font-mono font-bold text-sm text-emerald-600">
          {formatEtb(amount)}
        </p>

        <span className="text-[10px] font-bold text-amber-600">
          UNPAID
        </span>
      </div>
    </div>
  );
}

function LoadingMessage() {
  return (
    <div className="py-10 text-center text-sm text-gray-400">
      Loading payroll data...
    </div>
  );
}

function EmptyMessage({ message }: { message: string }) {
  return (
    <div className="py-10 text-center text-sm text-gray-400">
      {message}
    </div>
  );
}

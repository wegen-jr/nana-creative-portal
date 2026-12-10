"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileDown,
  Landmark,
  Lock,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import {
  ExpenseRecord,
  FinanceDetailsContext,
  FinanceTab,
  RevenueRecord,
} from "@/types/finance";
import financeService from "@/services/financeService";
import { useToast } from "@/contexts/ToastContext";
import { useAuth } from "@/hooks/useAuth";
import { useFinanceData } from "@/hooks/useFinanceData";
import { safeString } from "@/utils/apiHelpers";
import { formatETB } from "@/utils/financeMath";
import {
  exportExpenseVoucherPdf,
  exportFinancialStatementPdf,
  exportRevenueReceiptPdf,
} from "@/components/finance/financePdfExporter";
import FinanceKpiCards from "@/components/finance/FinanceKpiCards";
import RevenueLedger from "@/components/finance/RevenueLedger";
import ExpensesLedger from "@/components/finance/ExpensesLedger";
import CashflowAnalytics from "@/components/finance/CashflowAnalytics";
import RevenueFormModal from "@/components/finance/RevenueFormModal";
import ExpenseFormModal from "@/components/finance/ExpenseFormModal";
import FinanceRecordDrawer from "@/components/finance/FinanceRecordDrawer";
import ConfirmationModal from "@/components/common/ConfirmationModal";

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

export default function AdminFinancePage() {
  const toast = useToast();
  const { user } = useAuth();
  const {
    selectedYear,
    setSelectedYear,
    selectedMonth,
    setSelectedMonth,
    revenues,
    expenses,
    companies,
    hydratedPayroll,
    kpis,
    revBreakdown,
    expBreakdown,
    monthlyRevTotal,
    monthlyExpTotal,
    loading,
    isRefreshing,
    isClosingMonth,
    loadError,
    resolveRevenueCompany,
    refreshAll,
    goToNextMonth,
    closeSelectedMonth,
  } = useFinanceData();

  const [activeTab, setActiveTab] = useState<FinanceTab>("revenue");
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | number | null>(null);
  const [isCloseMonthModalOpen, setIsCloseMonthModalOpen] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Modals & Drawers
  const [isRevenueModalOpen, setIsRevenueModalOpen] = useState(false);
  const [revenueToEdit, setRevenueToEdit] = useState<RevenueRecord | null>(
    null
  );
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expenseToEdit, setExpenseToEdit] = useState<ExpenseRecord | null>(
    null
  );
  const [detailsContext, setDetailsContext] =
    useState<FinanceDetailsContext | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<FinanceDetailsContext | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleTabChange = (tab: FinanceTab) => {
    setActiveTab(tab);
    setStatusFilter("ALL");
    setCategoryFilter("ALL");
  };

  const revenueCategories = useMemo(() => {
    const set = new Set<string>();
    revenues.forEach((r) => {
      const cat = safeString(r.category).trim();
      if (cat) set.add(cat);
    });
    return Array.from(set).sort();
  }, [revenues]);

  const expenseCategories = useMemo(() => {
    const set = new Set<string>();
    expenses.forEach((e) => {
      const cat = safeString(e.category).trim();
      if (cat) set.add(cat);
    });
    return Array.from(set).sort();
  }, [expenses]);

  const filteredRevenues = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return revenues.filter((r) => {
      if (!r) return false;
      const matchesQ =
        !q ||
        safeString(r.title).toLowerCase().includes(q) ||
        safeString(r.source).toLowerCase().includes(q) ||
        safeString(r.category).toLowerCase().includes(q) ||
        safeString(r.referenceNo).toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === "ALL" ||
        safeString(r.status).toUpperCase() === statusFilter;
      const matchesCat =
        categoryFilter === "ALL" ||
        safeString(r.category).toLowerCase() === categoryFilter.toLowerCase();
      const dateStr = safeString(r.revenueDate).slice(0, 10);
      const matchesStart = !startDate || (dateStr && dateStr >= startDate);
      const matchesEnd = !endDate || (dateStr && dateStr <= endDate);
      return (
        matchesQ && matchesStatus && matchesCat && matchesStart && matchesEnd
      );
    });
  }, [revenues, searchTerm, statusFilter, categoryFilter, startDate, endDate]);

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return expenses.filter((e) => {
      if (!e) return false;
      const matchesQ =
        !q ||
        safeString(e.title).toLowerCase().includes(q) ||
        safeString(e.vendor).toLowerCase().includes(q) ||
        safeString(e.category).toLowerCase().includes(q) ||
        safeString(e.referenceNo).toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === "ALL" ||
        safeString(e.status).toUpperCase() === statusFilter;
      const matchesCat =
        categoryFilter === "ALL" ||
        safeString(e.category).toLowerCase() === categoryFilter.toLowerCase();
      const dateStr = safeString(e.expenseDate).slice(0, 10);
      const matchesStart = !startDate || (dateStr && dateStr >= startDate);
      const matchesEnd = !endDate || (dateStr && dateStr <= endDate);
      return (
        matchesQ && matchesStatus && matchesCat && matchesStart && matchesEnd
      );
    });
  }, [expenses, searchTerm, statusFilter, categoryFilter, startDate, endDate]);

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      statusFilter !== "ALL" ||
      categoryFilter !== "ALL" ||
      startDate ||
      endDate
  );

  const handleMarkRevenueReceived = async (rev: RevenueRecord) => {
    if (updatingId !== null) return;
    setUpdatingId(rev.id);
    try {
      await financeService.updateRevenue(rev.id, { status: "RECEIVED" });
      toast.success("Revenue marked as Received");
      await refreshAll(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMarkExpensePaid = async (exp: ExpenseRecord) => {
    if (updatingId !== null) return;
    setUpdatingId(exp.id);
    try {
      await financeService.updateExpense(exp.id, { status: "PAID" });
      toast.success("Expense marked as Paid");
      await refreshAll(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleMarkSettledFromDrawer = async (ctx: FinanceDetailsContext) => {
    if (ctx.kind === "revenue") {
      await handleMarkRevenueReceived(ctx.record);
    } else {
      await handleMarkExpensePaid(ctx.record);
    }
    setDetailsContext(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.kind === "revenue") {
        await financeService.deleteRevenue(deleteTarget.record.id);
        toast.success("Revenue record deleted");
      } else {
        await financeService.deleteExpense(deleteTarget.record.id);
        toast.success("Expense record deleted");
      }
      setDeleteTarget(null);
      await refreshAll(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditFromContext = (ctx: FinanceDetailsContext) => {
    if (ctx.kind === "revenue") {
      setRevenueToEdit(ctx.record);
      setIsRevenueModalOpen(true);
    } else {
      setExpenseToEdit(ctx.record);
      setIsExpenseModalOpen(true);
    }
  };

  const handleExportReport = async () => {
    setIsExportingPdf(true);
    try {
      await exportFinancialStatementPdf({
        periodLabel: `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`,
        preparedByName: safeString(user?.name).trim() || "Finance Officer",
        grossRevenueEtb: kpis.totalRevenueEtb,
        settledRevenueEtb: kpis.settledRevenueEtb,
        pendingReceivablesEtb: kpis.pendingReceivablesEtb,
        operationalExpensesEtb: kpis.operationalExpensesEtb,
        payrollEtb: kpis.payrollEtb,
        payrollApprovedCount: kpis.payrollCount,
        totalExpenditureEtb: kpis.totalOutflowEtb,
        netBalanceEtb: kpis.netOperatingBalanceEtb,
        revenues: filteredRevenues,
        expenses: filteredExpenses,
        payrollTasks: hydratedPayroll.tasks,
        resolveClientName: (rev) => resolveRevenueCompany(rev).name,
      });
      toast.success("Executive Financial Report PDF downloaded");
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadReceipt = async (rev: RevenueRecord) => {
    try {
      const { name, company } = resolveRevenueCompany(rev);
      const seq = Math.max(
        1,
        revenues.findIndex((r) => String(r.id) === String(rev.id)) + 1
      );
      await exportRevenueReceiptPdf(rev, name, company, seq);
      toast.success("Official Receipt PDF downloaded");
    } catch (err: unknown) {
      toast.handleApiError(err);
    }
  };

  const handleDownloadVoucher = async (exp: ExpenseRecord) => {
    try {
      const seq = Math.max(
        1,
        expenses.findIndex((e) => String(e.id) === String(exp.id)) + 1
      );
      await exportExpenseVoucherPdf(exp, seq);
      toast.success("Expense Voucher PDF downloaded");
    } catch (err: unknown) {
      toast.handleApiError(err);
    }
  };

  const handleDownloadFromDrawer = (ctx: FinanceDetailsContext) => {
    if (ctx.kind === "revenue") {
      void handleDownloadReceipt(ctx.record);
    } else {
      void handleDownloadVoucher(ctx.record);
    }
  };

  const deleteSubtitle = deleteTarget
    ? deleteTarget.kind === "revenue"
      ? `${deleteTarget.clientName} • ${safeString(
          deleteTarget.record.category,
          "General"
        )} • ${formatETB(deleteTarget.record.amount)}`
      : `${safeString(deleteTarget.record.vendor, "—")} • ${safeString(
          deleteTarget.record.category,
          "General"
        )} • ${formatETB(deleteTarget.record.amount)}`
    : undefined;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B3B24]/10 dark:bg-[#8CC63F]/15 text-[#0B3B24] dark:text-[#8CC63F] text-[10px] font-extrabold uppercase tracking-widest font-mono">
              <Landmark className="w-3 h-3" />
              <span>Finance &amp; Accounting</span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            Revenue, Expenses &amp; Financing
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-2xl">
            Track client retainers, operational expenses, approved payroll obligations, and live Profit &amp; Loss cashflow in pure ETB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refreshAll(true)}
            disabled={isRefreshing}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-border-subtle bg-bg-app hover:border-[#8CC63F] text-text-primary text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 text-[#8CC63F] ${
                isRefreshing ? "animate-spin" : ""
              }`}
            />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportReport()}
            disabled={isExportingPdf || loading}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-border-subtle bg-bg-app hover:border-[#8CC63F] text-text-primary text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-4 h-4 text-[#8CC63F]" />
            <span>{isExportingPdf ? "Exporting..." : "Export PDF Report"}</span>
          </button>

          <button
            type="button"
            disabled={kpis.isMonthClosed}
            onClick={() => {
              setExpenseToEdit(null);
              setIsExpenseModalOpen(true);
            }}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-border-subtle bg-bg-app hover:border-red-500/50 text-text-primary text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4 text-red-500" />
            <span>Record Expense</span>
          </button>

          <button
            type="button"
            disabled={kpis.isMonthClosed}
            onClick={() => {
              setRevenueToEdit(null);
              setIsRevenueModalOpen(true);
            }}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-[#8CC63F] hover:text-[#0B3B24] text-xs font-extrabold flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            <span>Record Revenue</span>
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
            onClick={() => void refreshAll(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B3B24] text-[#8CC63F] text-xs font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <FinanceKpiCards kpis={kpis} loading={loading} />

      {/* Period Selector & Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-4 shadow-sm">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-bg-app border border-border-subtle overflow-x-auto">
          {(
            [
              { id: "revenue", label: `Revenue (${revenues.length})` },
              { id: "expenses", label: `Expenses (${expenses.length})` },
              { id: "financing", label: "Financing & Cashflow" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === tab.id
                  ? "bg-[#0B3B24] text-[#8CC63F] shadow-sm"
                  : "text-gray-500 hover:text-text-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {kpis.isMonthClosed ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B3B24] text-[#8CC63F] text-xs font-extrabold">
              <Lock className="w-3.5 h-3.5" />
              <span>Month Closed</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Month Open</span>
            </span>
          )}

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            aria-label="Select Month"
            className="h-10 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-bold text-text-primary outline-none cursor-pointer"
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
            className="h-10 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-mono font-bold text-text-primary outline-none cursor-pointer"
          >
            {[
              selectedYear - 1,
              selectedYear,
              selectedYear + 1,
            ]
              .filter((v, i, arr) => arr.indexOf(v) === i)
              .map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
          </select>

          {!kpis.isMonthClosed ? (
            <button
              type="button"
              onClick={() => setIsCloseMonthModalOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500 text-amber-600 dark:text-amber-400 hover:text-white border border-amber-500/25 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Close Month</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={goToNextMonth}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-[#8CC63F] hover:text-[#0B3B24] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Go to Next Month</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Search & Filters for Ledgers */}
      {activeTab !== "financing" && (
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-4 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                activeTab === "revenue"
                  ? "Search title, client, category, ref..."
                  : "Search title, vendor, category, ref..."
              }
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-border-subtle bg-bg-app text-xs text-text-primary outline-none focus:border-[#8CC63F]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-11 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-semibold text-text-primary outline-none cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              {activeTab === "revenue" ? (
                <>
                  <option value="RECEIVED">Received</option>
                  <option value="PENDING">Pending</option>
                  <option value="CANCELLED">Cancelled</option>
                </>
              ) : (
                <>
                  <option value="PAID">Paid</option>
                  <option value="PENDING">Pending</option>
                  <option value="CANCELLED">Cancelled</option>
                </>
              )}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-11 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-semibold text-text-primary outline-none cursor-pointer"
            >
              <option value="ALL">All Categories</option>
              {(activeTab === "revenue"
                ? revenueCategories
                : expenseCategories
              ).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              title="Start Date"
              className="h-11 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs text-text-primary outline-none"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              title="End Date"
              className="h-11 px-3 rounded-xl border border-border-subtle bg-bg-app text-xs text-text-primary outline-none"
            />

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setStatusFilter("ALL");
                  setCategoryFilter("ALL");
                  setStartDate("");
                  setEndDate("");
                }}
                className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-500/10 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === "revenue" && (
        <RevenueLedger
          revenues={filteredRevenues}
          loading={loading}
          hasActiveFilters={hasActiveFilters}
          resolveRevenueCompany={resolveRevenueCompany}
          onCreateNew={() => {
            setRevenueToEdit(null);
            setIsRevenueModalOpen(true);
          }}
          onSelect={setDetailsContext}
          onEdit={(rev) => {
            setRevenueToEdit(rev);
            setIsRevenueModalOpen(true);
          }}
          onDelete={setDeleteTarget}
          onDownloadReceipt={(rev) => void handleDownloadReceipt(rev)}
          onMarkReceived={(rev) => void handleMarkRevenueReceived(rev)}
          updatingId={updatingId}
          isPeriodClosed={kpis.isMonthClosed}
        />
      )}

      {activeTab === "expenses" && (
        <ExpensesLedger
          expenses={filteredExpenses}
          loading={loading}
          hasActiveFilters={hasActiveFilters}
          onCreateNew={() => {
            setExpenseToEdit(null);
            setIsExpenseModalOpen(true);
          }}
          onSelect={setDetailsContext}
          onEdit={(exp) => {
            setExpenseToEdit(exp);
            setIsExpenseModalOpen(true);
          }}
          onDelete={setDeleteTarget}
          onDownloadVoucher={(exp) => void handleDownloadVoucher(exp)}
          onMarkPaid={(exp) => void handleMarkExpensePaid(exp)}
          updatingId={updatingId}
          isPeriodClosed={kpis.isMonthClosed}
        />
      )}

      {activeTab === "financing" && (
        <CashflowAnalytics
          periodLabel={`${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`}
          kpis={kpis}
          revBreakdown={revBreakdown}
          expBreakdown={expBreakdown}
          monthlyRevTotal={monthlyRevTotal}
          monthlyExpTotal={monthlyExpTotal}
        />
      )}

      <RevenueFormModal
        isOpen={isRevenueModalOpen}
        onClose={() => {
          setIsRevenueModalOpen(false);
          setRevenueToEdit(null);
        }}
        onSuccess={() => refreshAll(false)}
        revenueToEdit={revenueToEdit}
        companies={companies}
      />

      <ExpenseFormModal
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setExpenseToEdit(null);
        }}
        onSuccess={() => refreshAll(false)}
        expenseToEdit={expenseToEdit}
      />

      <FinanceRecordDrawer
        isOpen={!!detailsContext}
        onClose={() => setDetailsContext(null)}
        context={detailsContext}
        onEdit={handleEditFromContext}
        onDelete={setDeleteTarget}
        onDownloadDocument={handleDownloadFromDrawer}
        onMarkSettled={handleMarkSettledFromDrawer}
        isUpdatingStatus={updatingId !== null}
        isPeriodClosed={kpis.isMonthClosed}
      />

      <ConfirmationModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        isLoading={isDeleting}
        title={
          deleteTarget?.kind === "revenue"
            ? "Delete Revenue Record?"
            : "Delete Expense Record?"
        }
        message={`Are you sure you want to permanently delete "${safeString(
          deleteTarget?.record.title
        )}" (${deleteSubtitle || ""})?`}
        warningNote="This will immediately recalculate your live ETB Profit & Loss totals."
        confirmText="Delete Record"
      />

      <ConfirmationModal
        isOpen={isCloseMonthModalOpen}
        onClose={() => setIsCloseMonthModalOpen(false)}
        onConfirm={async () => {
          const ok = await closeSelectedMonth();
          if (ok) setIsCloseMonthModalOpen(false);
        }}
        isLoading={isClosingMonth}
        confirmVariant="warning"
        title={`Close ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}?`}
        message={`Target Period: ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear} • Total Revenue: ${formatETB(
          kpis.totalRevenueEtb
        )} • Operating Expenses: ${formatETB(
          kpis.operationalExpensesEtb
        )} • Payroll Obligation: ${formatETB(
          kpis.payrollEtb
        )} • Net Operating Balance: ${formatETB(kpis.netOperatingBalanceEtb)}`}
        warningNote={
          kpis.pendingPayrollEtb > 0
            ? `${kpis.payrollCount} approved deliverable(s) totaling ${formatETB(
                kpis.pendingPayrollEtb
              )} are currently UNPAID. Closing this month will mark them PAID via POST /payroll/close, archive the cycle, and reset active payouts to 0.00 ETB.`
            : "All approved payroll tasks for this period are settled. Closing will archive the cycle."
        }
        confirmText="Close Month & Mark Payroll Paid"
      />
    </div>
  );
}

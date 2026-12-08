"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building2,
  Calendar,
  Edit3,
  ExternalLink,
  FileDown,
  Landmark,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Company,
  CurrentPayrollCycleResponse,
  ExpenseRecord,
  MonthlyFinanceSummary,
  ProfitLossReport,
  RevenueRecord,
  ServiceDepartment,
  ServiceTier,
  Task,
  UserResponseDto,
} from "@/types/api.types";
import financeService from "@/services/financeService";
import companyService from "@/services/companyService";
import payrollService from "@/services/payrollService";
import taskService from "@/services/taskService";
import serviceDepartmentService from "@/services/serviceDepartmentService";
import userService from "@/services/userService";
import { useToast } from "@/contexts/ToastContext";
import { useAuth } from "@/hooks/useAuth";
import {
  extractErrorMessage,
  formatEtb,
  pickMonetaryAmount,
  safeDate,
  safeString,
  settledValue,
} from "@/utils/apiHelpers";
import { formatEnumLabel, sanitizeHttpUrl } from "@/utils/workspaceHelpers";
import { hydratePayrollData } from "@/utils/payrollHydration";
import {
  exportExpenseVoucherPdf,
  exportFinancialStatementPdf,
  exportRevenueReceiptPdf,
} from "@/utils/financePdfExport";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import RevenueDrawer from "@/components/finance/RevenueDrawer";
import ExpenseDrawer from "@/components/finance/ExpenseDrawer";
import FinanceDetailsDrawer, {
  FinanceDetailsContext,
  getFinanceStatusBadgeClass,
} from "@/components/finance/FinanceDetailsDrawer";

type FinanceTab = "revenue" | "expenses" | "financing";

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

function normalizeBreakdownEntries(
  raw: unknown
): Array<{ label: string; amount: number }> {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const obj = item as Record<string, unknown>;
        const label = safeString(
          obj.category || obj.status || obj.name || obj.label,
          "Other"
        );
        const amount = pickMonetaryAmount(
          obj.total,
          obj.totalAmount,
          obj.amount,
          obj.sum
        );
        return { label, amount };
      })
      .filter((x): x is { label: string; amount: number } => Boolean(x));
  }
  if (typeof raw === "object") {
    return Object.entries(raw as Record<string, unknown>).map(([k, v]) => ({
      label: formatEnumLabel(k),
      amount: pickMonetaryAmount(v),
    }));
  }
  return [];
}

export default function AdminFinancePage() {
  const toast = useToast();
  const { user } = useAuth();
  const mountedRef = useRef(true);

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(
    now.getMonth() + 1
  );
  const [activeTab, setActiveTab] = useState<FinanceTab>("revenue");

  // Live backend state
  const [revenues, setRevenues] = useState<RevenueRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [servicesMap, setServicesMap] = useState<
    Record<string, ServiceDepartment>
  >({});
  const [tiersMap, setTiersMap] = useState<Record<string, ServiceTier>>({});
  const [usersMap, setUsersMap] = useState<Record<string, UserResponseDto>>({});
  const [payroll, setPayroll] = useState<CurrentPayrollCycleResponse | null>(
    null
  );
  const [profitLoss, setProfitLoss] = useState<ProfitLossReport | null>(null);
  const [monthlyRevSummary, setMonthlyRevSummary] =
    useState<MonthlyFinanceSummary | null>(null);
  const [monthlyExpSummary, setMonthlyExpSummary] =
    useState<MonthlyFinanceSummary | null>(null);

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Drawers & Modals
  const [isRevenueDrawerOpen, setIsRevenueDrawerOpen] = useState(false);
  const [revenueToEdit, setRevenueToEdit] = useState<RevenueRecord | null>(
    null
  );
  const [isExpenseDrawerOpen, setIsExpenseDrawerOpen] = useState(false);
  const [expenseToEdit, setExpenseToEdit] = useState<ExpenseRecord | null>(
    null
  );
  const [detailsContext, setDetailsContext] =
    useState<FinanceDetailsContext | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<FinanceDetailsContext | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadFinanceData = useCallback(
    async (showRefreshToast = false) => {
      setLoadError(null);
      const results = await Promise.allSettled([
        financeService.getRevenues(),
        financeService.getExpenses(),
        financeService.getProfitLoss(selectedYear, selectedMonth),
        financeService.getMonthlyRevenueSummary(selectedYear, selectedMonth),
        financeService.getMonthlyExpenseSummary(selectedYear, selectedMonth),
        companyService.getAllCompanies(),
        payrollService.getCurrentCycle(),
        taskService.getAllTasks(),
        serviceDepartmentService.getAllServices(true),
        userService.getAllUsers(),
      ]);

      if (!mountedRef.current) return;

      const allFailed = results.every((r) => r.status === "rejected");
      if (allFailed) {
        const firstErr =
          results[0].status === "rejected" ? results[0].reason : null;
        const msg = extractErrorMessage(
          firstErr,
          "Unable to load Finance & Accounting records."
        );
        setLoadError(msg);
        toast.error(msg);
      } else if (showRefreshToast) {
        toast.success("Finance ledger synchronized");
      }

      setRevenues(settledValue(results[0], []));
      setExpenses(settledValue(results[1], []));
      setProfitLoss(
        results[2].status === "fulfilled" ? results[2].value : null
      );
      setMonthlyRevSummary(
        results[3].status === "fulfilled" ? results[3].value : null
      );
      setMonthlyExpSummary(
        results[4].status === "fulfilled" ? results[4].value : null
      );
      setCompanies(settledValue(results[5], []));
      setPayroll(results[6].status === "fulfilled" ? results[6].value : null);
      setTasks(settledValue(results[7], []));

      const fetchedServices = settledValue(results[8], []);
      const sMap: Record<string, ServiceDepartment> = {};
      const tMap: Record<string, ServiceTier> = {};
      if (Array.isArray(fetchedServices)) {
        fetchedServices.forEach((s) => {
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

      const fetchedUsers = settledValue(results[9], []);
      const uMap: Record<string, UserResponseDto> = {};
      if (Array.isArray(fetchedUsers)) {
        fetchedUsers.forEach((u) => {
          if (u?.id) uMap[u.id] = u;
        });
      }
      setUsersMap(uMap);

      setLoading(false);
      setIsRefreshing(false);
    },
    [selectedYear, selectedMonth, toast]
  );

  useEffect(() => {
    mountedRef.current = true;
    try {
      [
        "nana_finance_revenues",
        "nana_finance_expenses",
        "nana_revenues",
        "nana_expenses",
        "finance_revenues",
        "finance_expenses",
      ].forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
    void loadFinanceData(false);
    return () => {
      mountedRef.current = false;
    };
  }, [loadFinanceData]);

  const companiesMap = useMemo(() => {
    const map: Record<string, Company> = {};
    companies.forEach((c) => {
      if (c?.id) map[c.id] = c;
    });
    return map;
  }, [companies]);

  const resolveRevenueCompany = useCallback(
    (rev: RevenueRecord): { name: string; company?: Company } => {
      const ext = rev as RevenueRecord & {
        companyId?: string;
        company?: Company;
      };
      if (ext.company?.companyName) {
        return { name: ext.company.companyName, company: ext.company };
      }
      if (ext.companyId && companiesMap[ext.companyId]) {
        return {
          name: companiesMap[ext.companyId].companyName,
          company: companiesMap[ext.companyId],
        };
      }
      if (rev.source && companiesMap[rev.source]) {
        return {
          name: companiesMap[rev.source].companyName,
          company: companiesMap[rev.source],
        };
      }
      const matchedByName = companies.find(
        (c) =>
          c.companyName.trim().toLowerCase() ===
          safeString(rev.source).trim().toLowerCase()
      );
      if (matchedByName) {
        return { name: matchedByName.companyName, company: matchedByName };
      }
      return { name: safeString(rev.source, "—") };
    },
    [companies, companiesMap]
  );

  // Reset tab-specific filters on tab switch
  const handleTabChange = (tab: FinanceTab) => {
    setActiveTab(tab);
    setStatusFilter("ALL");
    setCategoryFilter("ALL");
  };

  const hydratedPayroll = useMemo(
    () =>
      hydratePayrollData(payroll, {
        tasks,
        companiesMap,
        servicesMap,
        tiersMap,
        usersMap,
      }),
    [payroll, tasks, companiesMap, servicesMap, tiersMap, usersMap]
  );

  // KPI calculations strictly from live backend data in pure ETB
  const kpis = useMemo(() => {
    const revSumAll = revenues
      .filter((r) => safeString(r.status).toUpperCase() !== "CANCELLED")
      .reduce((sum, r) => sum + pickMonetaryAmount(r.amount), 0);

    const expSumAll = expenses
      .filter((e) => safeString(e.status).toUpperCase() !== "CANCELLED")
      .reduce((sum, e) => sum + pickMonetaryAmount(e.amount), 0);

    const totalRevenueEtb =
      profitLoss !== null &&
      (profitLoss.totalRevenue !== undefined ||
        profitLoss.totalRevenues !== undefined ||
        profitLoss.receivedRevenue !== undefined)
        ? pickMonetaryAmount(
            profitLoss.totalRevenue,
            profitLoss.totalRevenues,
            profitLoss.receivedRevenue
          )
        : revSumAll;

    const operationalExpensesEtb =
      profitLoss !== null &&
      (profitLoss.totalExpenses !== undefined ||
        profitLoss.totalExpense !== undefined ||
        profitLoss.paidExpenses !== undefined)
        ? pickMonetaryAmount(
            profitLoss.totalExpenses,
            profitLoss.totalExpense,
            profitLoss.paidExpenses
          )
        : expSumAll;

    const payrollEtb = hydratedPayroll.totalEtb;
    const totalExpensesEtb = operationalExpensesEtb + payrollEtb;
    const netProfitEtb = totalRevenueEtb - totalExpensesEtb;

    const pendingReceivablesEtb = revenues
      .filter((r) => {
        const st = safeString(r.status).toUpperCase();
        return st === "PENDING" || st === "UNPAID";
      })
      .reduce((sum, r) => sum + pickMonetaryAmount(r.amount), 0);

    const settledRevenueEtb = revenues
      .filter((r) => safeString(r.status).toUpperCase() === "RECEIVED")
      .reduce((sum, r) => sum + pickMonetaryAmount(r.amount), 0);

    return {
      totalRevenueEtb,
      settledRevenueEtb,
      operationalExpensesEtb,
      totalExpensesEtb,
      netProfitEtb,
      pendingReceivablesEtb,
      payrollEtb,
      payrollCount: hydratedPayroll.approvedCount,
    };
  }, [revenues, expenses, profitLoss, hydratedPayroll]);

  // Dynamic category options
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
      return matchesQ && matchesStatus && matchesCat && matchesStart && matchesEnd;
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
      return matchesQ && matchesStatus && matchesCat && matchesStart && matchesEnd;
    });
  }, [expenses, searchTerm, statusFilter, categoryFilter, startDate, endDate]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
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
      await loadFinanceData(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditFromContext = (ctx: FinanceDetailsContext) => {
    if (ctx.kind === "revenue") {
      setRevenueToEdit(ctx.record);
      setIsRevenueDrawerOpen(true);
    } else {
      setExpenseToEdit(ctx.record);
      setIsExpenseDrawerOpen(true);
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
        totalExpenditureEtb: kpis.totalExpensesEtb,
        netBalanceEtb: kpis.netProfitEtb,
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

  const revBreakdown = useMemo(
    () =>
      normalizeBreakdownEntries(
        profitLoss?.revenueByCategory || monthlyRevSummary?.byCategory
      ),
    [profitLoss, monthlyRevSummary]
  );

  const expBreakdown = useMemo(
    () =>
      normalizeBreakdownEntries(
        profitLoss?.expenseByCategory || monthlyExpSummary?.byCategory
      ),
    [profitLoss, monthlyExpSummary]
  );

  const monthlyRevTotal = pickMonetaryAmount(
    monthlyRevSummary?.totalRevenue,
    monthlyRevSummary?.totalAmount,
    monthlyRevSummary?.receivedAmount,
    kpis.totalRevenueEtb
  );

  const monthlyExpTotal = pickMonetaryAmount(
    monthlyExpSummary?.totalExpenses,
    monthlyExpSummary?.totalExpense,
    monthlyExpSummary?.totalAmount,
    monthlyExpSummary?.paidAmount,
    kpis.totalExpensesEtb
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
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
            onClick={() => {
              setIsRefreshing(true);
              void loadFinanceData(true);
            }}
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
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#8CC63F]/50 bg-[#8CC63F]/10 hover:bg-[#8CC63F]/20 text-[#0B3B24] dark:text-[#8CC63F] text-xs font-extrabold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            <span>{isExportingPdf ? "Exporting..." : "Export PDF Report"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExpenseToEdit(null);
              setIsExpenseDrawerOpen(true);
            }}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-border-subtle bg-bg-app hover:border-amber-500 text-text-primary text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-500" />
            <span>Record Expense</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRevenueToEdit(null);
              setIsRevenueDrawerOpen(true);
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] text-xs font-extrabold tracking-wide shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Record Revenue</span>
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
            onClick={() => void loadFinanceData(false)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Executive Financial KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Total Revenue (ETB)
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl font-extrabold font-mono text-text-primary">
              <AnimatedCounter
                value={kpis.totalRevenueEtb}
                suffix=" ETB"
                decimals={2}
              />
            </p>
            <p className="text-[11px] text-gray-400 mt-1">
              {revenues.length} recorded {revenues.length === 1 ? "entry" : "entries"}
            </p>
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Total Expenses (ETB)
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ArrowDownRight className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl font-extrabold font-mono text-text-primary">
              <AnimatedCounter
                value={kpis.totalExpensesEtb}
                suffix=" ETB"
                decimals={2}
              />
            </p>
            <p className="text-[11px] text-gray-400 mt-1">
              + {formatEtb(kpis.payrollEtb)} active payroll ({kpis.payrollCount} approved)
            </p>
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Net Operating Balance
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p
              className={`text-2xl font-extrabold font-mono ${
                kpis.netProfitEtb >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-red-500"
              }`}
            >
              <AnimatedCounter
                value={kpis.netProfitEtb}
                suffix=" ETB"
                decimals={2}
              />
            </p>
            <p className="text-[11px] text-gray-400 mt-1">
              {MONTH_NAMES[selectedMonth - 1]} {selectedYear} P&amp;L
            </p>
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Pending Receivables
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-2xl font-extrabold font-mono text-text-primary">
              <AnimatedCounter
                value={kpis.pendingReceivablesEtb}
                suffix=" ETB"
                decimals={2}
              />
            </p>
            <p className="text-[11px] text-gray-400 mt-1">
              Awaiting client settlement
            </p>
          </div>
        </div>
      </div>

      {/* Tab Switcher + Period Selector */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-3.5 sm:p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="inline-flex flex-wrap items-center rounded-xl border border-border-subtle bg-bg-app p-1 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => handleTabChange("revenue")}
            className={`min-h-[44px] sm:min-h-[38px] px-4 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === "revenue"
                ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                : "text-gray-500 hover:text-text-primary"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Revenue Ledger</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("expenses")}
            className={`min-h-[44px] sm:min-h-[38px] px-4 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === "expenses"
                ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                : "text-gray-500 hover:text-text-primary"
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Expenses Ledger</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("financing")}
            className={`min-h-[44px] sm:min-h-[38px] px-4 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === "financing"
                ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                : "text-gray-500 hover:text-text-primary"
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>Financing &amp; Cashflow</span>
          </button>
        </div>

        {/* Period Selector for Monthly Summary & P/L */}
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-[#8CC63F]" />
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            aria-label="Select month"
            className="min-h-[44px] sm:min-h-[38px] px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-bold text-text-primary outline-none focus:border-[#8CC63F] cursor-pointer"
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
            aria-label="Select year"
            className="min-h-[44px] sm:min-h-[38px] px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-mono font-bold text-text-primary outline-none focus:border-[#8CC63F] cursor-pointer"
          >
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(
              (yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              )
            )}
          </select>
        </div>
      </div>

      {/* Filter Bar for Revenue & Expenses Ledgers */}
      {activeTab !== "financing" && (
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-4 shadow-xs grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder={
                activeTab === "revenue"
                  ? "Search title, client source, category, ref..."
                  : "Search title, vendor, category, ref..."
              }
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle bg-bg-app text-xs sm:text-sm text-text-primary outline-none focus:border-[#8CC63F]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="min-h-[44px] px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-bold text-text-primary outline-none focus:border-[#8CC63F] cursor-pointer"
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
            aria-label="Filter by category"
            className="min-h-[44px] px-3 rounded-xl border border-border-subtle bg-bg-app text-xs font-bold text-text-primary outline-none focus:border-[#8CC63F] cursor-pointer"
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

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              className="w-full min-h-[44px] px-2.5 rounded-xl border border-border-subtle bg-bg-app text-xs font-mono text-text-primary outline-none focus:border-[#8CC63F]"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              className="w-full min-h-[44px] px-2.5 rounded-xl border border-border-subtle bg-bg-app text-xs font-mono text-text-primary outline-none focus:border-[#8CC63F]"
            />
          </div>
        </div>
      )}

      {/* TAB 1: REVENUE LEDGER */}
      {activeTab === "revenue" && (
        <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block w-full max-w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-border-subtle bg-bg-app/60">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <th className="py-3.5 px-4">Title &amp; Category</th>
                  <th className="py-3.5 px-4">Client / Source</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Amount (ETB)</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-gray-400">
                      Loading revenue records...
                    </td>
                  </tr>
                ) : filteredRevenues.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center">
                      <div className="max-w-sm mx-auto space-y-3">
                        <p className="text-xs text-gray-400">
                          No revenue entries match your filters.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setRevenueToEdit(null);
                            setIsRevenueDrawerOpen(true);
                          }}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Record Revenue</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredRevenues.map((rev) => {
                    const clientName = resolveRevenueCompany(rev).name;
                    return (
                      <tr
                        key={rev.id}
                        onClick={() =>
                          setDetailsContext({ kind: "revenue", record: rev })
                        }
                        className="hover:bg-border-subtle/25 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-text-primary text-sm truncate max-w-xs">
                            {safeString(rev.title, "—")}
                          </p>
                          {rev.category && (
                            <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-bg-app border border-border-subtle text-[10px] font-bold text-gray-500 dark:text-gray-300">
                              <Tag className="w-2.5 h-2.5 text-[#8CC63F]" />
                              <span>{rev.category}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-text-primary whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-[#8CC63F]" />
                            <span>{clientName}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-gray-500 dark:text-gray-300 whitespace-nowrap">
                          {safeDate(rev.revenueDate)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                            <Banknote className="w-3.5 h-3.5" />
                            <span>{formatEtb(rev.amount)}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${getFinanceStatusBadgeClass(
                              rev.status
                            )}`}
                          >
                            {formatEnumLabel(rev.status)}
                          </span>
                        </td>
                        <td
                          className="py-3.5 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDownloadReceipt(rev)}
                              className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#8CC63F]/10 hover:bg-[#8CC63F]/20 text-[#0B3B24] dark:text-[#8CC63F] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                              title="Download Receipt PDF"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              <span>Receipt PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRevenueToEdit(rev);
                                setIsRevenueDrawerOpen(true);
                              }}
                              className="min-h-[40px] min-w-[40px] p-2 rounded-lg text-gray-500 hover:text-[#8CC63F] hover:bg-bg-app cursor-pointer inline-flex items-center justify-center"
                              aria-label="Edit revenue"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({ kind: "revenue", record: rev })
                              }
                              className="min-h-[40px] min-w-[40px] p-2 rounded-lg text-gray-500 hover:text-red-500 hover:bg-red-500/10 cursor-pointer inline-flex items-center justify-center"
                              aria-label="Delete revenue"
                            >
                              <Trash2 className="w-4 h-4" />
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

          {/* Mobile Stacked Cards (< 768px) */}
          <div className="md:hidden divide-y divide-border-subtle">
            {loading ? (
              <div className="p-8 text-center text-xs text-gray-400">
                Loading revenue records...
              </div>
            ) : filteredRevenues.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-gray-400">
                  No revenue entries match your filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setRevenueToEdit(null);
                    setIsRevenueDrawerOpen(true);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B3B24] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record Revenue</span>
                </button>
              </div>
            ) : (
              filteredRevenues.map((rev) => {
                const clientName = resolveRevenueCompany(rev).name;
                return (
                  <div
                    key={rev.id}
                    onClick={() =>
                      setDetailsContext({ kind: "revenue", record: rev })
                    }
                    className="p-4 space-y-2.5 cursor-pointer hover:bg-border-subtle/20"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-text-primary text-sm truncate">
                          {safeString(rev.title, "—")}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                          {clientName} • {safeDate(rev.revenueDate)}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg shrink-0">
                        {formatEtb(rev.amount)}
                      </span>
                    </div>

                    <div
                      className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle/50"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getFinanceStatusBadgeClass(
                          rev.status
                        )}`}
                      >
                        {formatEnumLabel(rev.status)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDownloadReceipt(rev)}
                          className="min-h-[44px] px-2.5 rounded-lg text-xs font-bold text-[#0B3B24] dark:text-[#8CC63F] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>Receipt PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDetailsContext({ kind: "revenue", record: rev })
                          }
                          className="min-h-[44px] px-2.5 text-xs font-semibold text-gray-500 dark:text-gray-300 cursor-pointer"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRevenueToEdit(rev);
                            setIsRevenueDrawerOpen(true);
                          }}
                          className="min-h-[44px] px-2.5 text-xs font-bold text-text-primary cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ kind: "revenue", record: rev })
                          }
                          className="min-h-[44px] px-2.5 text-xs font-bold text-red-500 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EXPENSES LEDGER */}
      {activeTab === "expenses" && (
        <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block w-full max-w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-border-subtle bg-bg-app/60">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <th className="py-3.5 px-4">Title &amp; Category</th>
                  <th className="py-3.5 px-4">Vendor / Payee</th>
                  <th className="py-3.5 px-4">Date &amp; Receipt</th>
                  <th className="py-3.5 px-4">Amount (ETB)</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-gray-400">
                      Loading expense records...
                    </td>
                  </tr>
                ) : filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center">
                      <div className="max-w-sm mx-auto space-y-3">
                        <p className="text-xs text-gray-400">
                          No expense entries match your filters.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setExpenseToEdit(null);
                            setIsExpenseDrawerOpen(true);
                          }}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Record Expense</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((exp) => {
                    const receiptHref = sanitizeHttpUrl(exp.receiptUrl);
                    return (
                      <tr
                        key={exp.id}
                        onClick={() =>
                          setDetailsContext({ kind: "expense", record: exp })
                        }
                        className="hover:bg-border-subtle/25 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-text-primary text-sm truncate max-w-xs">
                            {safeString(exp.title, "—")}
                          </p>
                          {exp.category && (
                            <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-bg-app border border-border-subtle text-[10px] font-bold text-gray-500 dark:text-gray-300">
                              <Tag className="w-2.5 h-2.5 text-[#8CC63F]" />
                              <span>{exp.category}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-text-primary whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <Store className="w-3.5 h-3.5 text-[#8CC63F]" />
                            <span>{safeString(exp.vendor, "—")}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="space-y-1">
                            <span className="font-mono text-gray-500 dark:text-gray-300 block">
                              {safeDate(exp.expenseDate)}
                            </span>
                            {receiptHref && (
                              <a
                                href={receiptHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-primary dark:text-[#8CC63F] hover:underline"
                              >
                                <span>Receipt</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono font-bold">
                            <Banknote className="w-3.5 h-3.5" />
                            <span>{formatEtb(exp.amount)}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${getFinanceStatusBadgeClass(
                              exp.status
                            )}`}
                          >
                            {formatEnumLabel(exp.status)}
                          </span>
                        </td>
                        <td
                          className="py-3.5 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDownloadVoucher(exp)}
                              className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                              title="Download Voucher PDF"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              <span>Voucher PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setExpenseToEdit(exp);
                                setIsExpenseDrawerOpen(true);
                              }}
                              className="min-h-[40px] min-w-[40px] p-2 rounded-lg text-gray-500 hover:text-[#8CC63F] hover:bg-bg-app cursor-pointer inline-flex items-center justify-center"
                              aria-label="Edit expense"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({ kind: "expense", record: exp })
                              }
                              className="min-h-[40px] min-w-[40px] p-2 rounded-lg text-gray-500 hover:text-red-500 hover:bg-red-500/10 cursor-pointer inline-flex items-center justify-center"
                              aria-label="Delete expense"
                            >
                              <Trash2 className="w-4 h-4" />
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

          {/* Mobile Stacked Cards (< 768px) */}
          <div className="md:hidden divide-y divide-border-subtle">
            {loading ? (
              <div className="p-8 text-center text-xs text-gray-400">
                Loading expense records...
              </div>
            ) : filteredExpenses.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-gray-400">
                  No expense entries match your filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setExpenseToEdit(null);
                    setIsExpenseDrawerOpen(true);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B3B24] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record Expense</span>
                </button>
              </div>
            ) : (
              filteredExpenses.map((exp) => (
                <div
                  key={exp.id}
                  onClick={() =>
                    setDetailsContext({ kind: "expense", record: exp })
                  }
                  className="p-4 space-y-2.5 cursor-pointer hover:bg-border-subtle/20"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-text-primary text-sm truncate">
                        {safeString(exp.title, "—")}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {safeString(exp.vendor, "—")} •{" "}
                        {safeDate(exp.expenseDate)}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-lg shrink-0">
                      {formatEtb(exp.amount)}
                    </span>
                  </div>

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle/50"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getFinanceStatusBadgeClass(
                        exp.status
                      )}`}
                    >
                      {formatEnumLabel(exp.status)}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDownloadVoucher(exp)}
                        className="min-h-[44px] px-2.5 rounded-lg text-xs font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>Voucher PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDetailsContext({ kind: "expense", record: exp })
                        }
                        className="min-h-[44px] px-2.5 text-xs font-semibold text-gray-500 dark:text-gray-300 cursor-pointer"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExpenseToEdit(exp);
                          setIsExpenseDrawerOpen(true);
                        }}
                        className="min-h-[44px] px-2.5 text-xs font-bold text-text-primary cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ kind: "expense", record: exp })
                        }
                        className="min-h-[44px] px-2.5 text-xs font-bold text-red-500 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: FINANCING & CASHFLOW OVERVIEW */}
      {activeTab === "financing" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div>
                <h2 className="text-sm font-extrabold text-text-primary uppercase tracking-wider">
                  {MONTH_NAMES[selectedMonth - 1]} {selectedYear} Cashflow Summary
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Live totals from /finance/profit-loss &amp; monthly summaries
                </p>
              </div>
              <Landmark className="w-5 h-5 text-[#8CC63F]" />
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between">
                <span className="font-bold text-text-primary">
                  Monthly Revenue Inflow
                </span>
                <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatEtb(monthlyRevTotal)}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between">
                <span className="font-bold text-text-primary">
                  Monthly Operating Expenses
                </span>
                <span className="font-mono font-extrabold text-amber-600 dark:text-amber-400">
                  {formatEtb(monthlyExpTotal)}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between">
                <span className="font-bold text-text-primary">
                  Active Approved Payroll Obligation
                </span>
                <span className="font-mono font-extrabold text-text-primary">
                  {formatEtb(kpis.payrollEtb)}
                </span>
              </div>
              <div className="p-4 rounded-xl bg-[#0B3B24] text-[#F7F9F8] flex items-center justify-between">
                <span className="font-extrabold uppercase tracking-wider text-[#8CC63F]">
                  Net Operating Balance
                </span>
                <span className="font-mono font-extrabold text-base text-[#8CC63F]">
                  {formatEtb(kpis.netProfitEtb)}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm space-y-5">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-text-primary mb-2.5">
                Revenue by Category
              </h3>
              {revBreakdown.length === 0 ? (
                <p className="text-xs text-gray-400">
                  No category breakdown returned for this period yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {revBreakdown.map((item) => (
                    <div
                      key={`rev-cat-${item.label}`}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-bg-app border border-border-subtle text-xs"
                    >
                      <span className="font-bold text-text-primary">
                        {item.label}
                      </span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatEtb(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-text-primary mb-2.5">
                Expenses by Category
              </h3>
              {expBreakdown.length === 0 ? (
                <p className="text-xs text-gray-400">
                  No expense category breakdown returned for this period yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {expBreakdown.map((item) => (
                    <div
                      key={`exp-cat-${item.label}`}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-bg-app border border-border-subtle text-xs"
                    >
                      <span className="font-bold text-text-primary">
                        {item.label}
                      </span>
                      <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                        {formatEtb(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Drawers & Modals */}
      <RevenueDrawer
        isOpen={isRevenueDrawerOpen}
        onClose={() => {
          setIsRevenueDrawerOpen(false);
          setRevenueToEdit(null);
        }}
        onSuccess={() => void loadFinanceData(false)}
        revenueToEdit={revenueToEdit}
        companies={companies}
      />

      <ExpenseDrawer
        isOpen={isExpenseDrawerOpen}
        onClose={() => {
          setIsExpenseDrawerOpen(false);
          setExpenseToEdit(null);
        }}
        onSuccess={() => void loadFinanceData(false)}
        expenseToEdit={expenseToEdit}
      />

      <FinanceDetailsDrawer
        isOpen={!!detailsContext}
        onClose={() => setDetailsContext(null)}
        context={detailsContext}
        resolvedClientName={
          detailsContext?.kind === "revenue"
            ? resolveRevenueCompany(detailsContext.record).name
            : undefined
        }
        onDownloadPdf={handleDownloadFromDrawer}
        onEdit={handleEditFromContext}
        onDelete={(ctx) => setDeleteTarget(ctx)}
      />

      <ConfirmationModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={
          deleteTarget?.kind === "revenue"
            ? "Delete Revenue Record"
            : "Delete Expense Record"
        }
        message={`Are you sure you want to permanently delete "${safeString(
          deleteTarget?.record.title,
          "this entry"
        )}" (${formatEtb(deleteTarget?.record.amount ?? 0)})?`}
        confirmText="Delete Entry"
        confirmVariant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}

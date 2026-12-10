"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Company,
  CurrentPayrollCycleResponse,
  PayrollCycle,
  ServiceDepartment,
  ServiceTier,
  Task,
  UserResponseDto,
} from "@/types/api.types";
import {
  ExpenseRecord,
  FinanceBreakdownEntry,
  FinanceKpis,
  MonthlyFinanceSummary,
  ProfitLossReport,
  RevenueRecord,
} from "@/types/finance";
import financeService from "@/services/financeService";
import companyService from "@/services/companyService";
import payrollService from "@/services/payrollService";
import taskService from "@/services/taskService";
import serviceDepartmentService from "@/services/serviceDepartmentService";
import userService from "@/services/userService";
import { useToast } from "@/contexts/ToastContext";
import {
  extractErrorMessage,
  pickMonetaryAmount,
  safeString,
  settledValue,
} from "@/utils/apiHelpers";
import {
  hydrateArchivedCycle,
  hydratePayrollData,
} from "@/utils/payrollHydration";
import {
  computeFinanceKpis,
  doesDateMatchPeriod,
  findClosedCycleForPeriod,
  formatPeriodLabel,
  fromCents,
  getMonthDateRange,
  getNextMonthPeriod,
  normalizeBreakdownEntries,
  sumAmounts,
  toCents,
} from "@/utils/financeMath";

export interface UseFinanceDataResult {
  selectedYear: number;
  setSelectedYear: (year: number) => void;
  selectedMonth: number;
  setSelectedMonth: (month: number) => void;
  revenues: RevenueRecord[];
  expenses: ExpenseRecord[];
  companies: Company[];
  companiesMap: Record<string, Company>;
  hydratedPayroll: ReturnType<typeof hydratePayrollData>;
  profitLoss: ProfitLossReport | null;
  monthlyRevSummary: MonthlyFinanceSummary | null;
  monthlyExpSummary: MonthlyFinanceSummary | null;
  kpis: FinanceKpis;
  revBreakdown: FinanceBreakdownEntry[];
  expBreakdown: FinanceBreakdownEntry[];
  monthlyRevTotal: number;
  monthlyExpTotal: number;
  loading: boolean;
  isRefreshing: boolean;
  isClosingMonth: boolean;
  loadError: string | null;
  resolveRevenueCompany: (rev: RevenueRecord) => {
    name: string;
    company?: Company;
  };
  refreshAll: (showRefreshToast?: boolean) => Promise<void>;
  goToNextMonth: () => void;
  closeSelectedMonth: () => Promise<boolean>;
}

export function useFinanceData(): UseFinanceDataResult {
  const toast = useToast();
  const mountedRef = useRef(true);

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(
    now.getMonth() + 1
  );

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
  const [payrollHistory, setPayrollHistory] = useState<PayrollCycle[]>([]);
  const [profitLoss, setProfitLoss] = useState<ProfitLossReport | null>(null);
  const [monthlyRevSummary, setMonthlyRevSummary] =
    useState<MonthlyFinanceSummary | null>(null);
  const [monthlyExpSummary, setMonthlyExpSummary] =
    useState<MonthlyFinanceSummary | null>(null);

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isClosingMonth, setIsClosingMonth] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshAll = useCallback(
    async (showRefreshToast = false) => {
      setLoadError(null);
      if (showRefreshToast) {
        setIsRefreshing(true);
      }

      const { startDate, endDate } = getMonthDateRange(
        selectedYear,
        selectedMonth
      );

      const results = await Promise.allSettled([
        financeService.getRevenues({ startDate, endDate }),
        financeService.getExpenses({ startDate, endDate }),
        financeService.getProfitLoss(selectedYear, selectedMonth),
        financeService.getMonthlyRevenueSummary(selectedYear, selectedMonth),
        financeService.getMonthlyExpenseSummary(selectedYear, selectedMonth),
        companyService.getAllCompanies(),
        payrollService.getCurrentCycle(),
        payrollService.getPayrollHistory(),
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
      const historyList = settledValue(results[7], []);
      setPayrollHistory(Array.isArray(historyList) ? historyList : []);
      setTasks(settledValue(results[8], []));

      const fetchedServices = settledValue(results[9], []);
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

      const fetchedUsers = settledValue(results[10], []);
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
    void Promise.resolve().then(() => {
      if (mountedRef.current) {
        void refreshAll(false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [refreshAll]);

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
        company?: Company;
      };
      if (ext.company?.companyName) {
        return { name: ext.company.companyName, company: ext.company };
      }
      if (rev.companyId && companiesMap[rev.companyId]) {
        return {
          name: companiesMap[rev.companyId].companyName,
          company: companiesMap[rev.companyId],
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

  const kpis = useMemo(() => {
    const closedCycle = findClosedCycleForPeriod(
      payrollHistory,
      selectedYear,
      selectedMonth
    );
    const hydratedClosed = closedCycle
      ? hydrateArchivedCycle(closedCycle, {
          tasks,
          companiesMap,
          servicesMap,
          tiersMap,
          usersMap,
        })
      : null;

    const currentNow = new Date();
    const isCurrentCalendarMonth =
      selectedYear === currentNow.getFullYear() &&
      selectedMonth === currentNow.getMonth() + 1;

    const openTasksForPeriod = hydratedPayroll.tasks.filter((t) =>
      t.approvedAt
        ? doesDateMatchPeriod(t.approvedAt, selectedYear, selectedMonth)
        : isCurrentCalendarMonth
    );

    const pendingPayrollEtb = closedCycle
      ? 0
      : openTasksForPeriod.length > 0
      ? sumAmounts(openTasksForPeriod.map((t) => t.rateEtb))
      : isCurrentCalendarMonth
      ? hydratedPayroll.totalEtb
      : 0;

    const paidPayrollEtb = hydratedClosed ? hydratedClosed.totalEtb : 0;
    const payrollCount = hydratedClosed
      ? hydratedClosed.tasks.length
      : openTasksForPeriod.length > 0
      ? openTasksForPeriod.length
      : isCurrentCalendarMonth
      ? hydratedPayroll.approvedCount
      : 0;

    return computeFinanceKpis({
      revenues,
      expenses,
      profitLoss,
      paidPayrollEtb,
      pendingPayrollEtb,
      payrollCount,
      isMonthClosed: Boolean(closedCycle),
      closedCycleLabel: hydratedClosed?.periodLabel,
      closedPaidOn: hydratedClosed?.paidOn,
    });
  }, [
    revenues,
    expenses,
    profitLoss,
    payrollHistory,
    hydratedPayroll,
    selectedYear,
    selectedMonth,
    tasks,
    companiesMap,
    servicesMap,
    tiersMap,
    usersMap,
  ]);

  const goToNextMonth = useCallback(() => {
    const next = getNextMonthPeriod(selectedYear, selectedMonth);
    setSelectedYear(next.year);
    setSelectedMonth(next.month);
  }, [selectedYear, selectedMonth, setSelectedYear, setSelectedMonth]);

  const closeSelectedMonth = useCallback(async (): Promise<boolean> => {
    if (isClosingMonth) return false;
    setIsClosingMonth(true);
    try {
      const periodLabel = formatPeriodLabel(selectedYear, selectedMonth);
      await payrollService.closeCycle({
        periodLabel,
        etbRate: 1,
        paidOn: new Date().toISOString().split("T")[0],
      });
      toast.success(
        `Period "${periodLabel}" payroll marked PAID & archived. Next month starts at 0.00 ETB.`
      );
      await refreshAll(false);
      return true;
    } catch (err: unknown) {
      toast.handleApiError(err);
      return false;
    } finally {
      setIsClosingMonth(false);
    }
  }, [isClosingMonth, selectedYear, selectedMonth, toast, refreshAll]);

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

  const monthlyRevTotal = fromCents(
    toCents(
      pickMonetaryAmount(
        monthlyRevSummary?.totalRevenue,
        monthlyRevSummary?.totalAmount,
        monthlyRevSummary?.receivedAmount,
        kpis.totalRevenueEtb
      )
    )
  );

  const monthlyExpTotal = fromCents(
    toCents(
      pickMonetaryAmount(
        monthlyExpSummary?.totalExpenses,
        monthlyExpSummary?.totalExpense,
        monthlyExpSummary?.totalAmount,
        monthlyExpSummary?.paidAmount,
        kpis.totalOutflowEtb
      )
    )
  );

  return {
    selectedYear,
    setSelectedYear,
    selectedMonth,
    setSelectedMonth,
    revenues,
    expenses,
    companies,
    companiesMap,
    hydratedPayroll,
    profitLoss,
    monthlyRevSummary,
    monthlyExpSummary,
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
  };
}

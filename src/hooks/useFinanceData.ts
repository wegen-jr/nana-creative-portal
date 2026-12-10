"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Company,
  CurrentPayrollCycleResponse,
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
import { hydratePayrollData } from "@/utils/payrollHydration";
import {
  computeFinanceKpis,
  fromCents,
  getMonthDateRange,
  normalizeBreakdownEntries,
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
  loadError: string | null;
  resolveRevenueCompany: (rev: RevenueRecord) => {
    name: string;
    company?: Company;
  };
  refreshAll: (showRefreshToast?: boolean) => Promise<void>;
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
  const [profitLoss, setProfitLoss] = useState<ProfitLossReport | null>(null);
  const [monthlyRevSummary, setMonthlyRevSummary] =
    useState<MonthlyFinanceSummary | null>(null);
  const [monthlyExpSummary, setMonthlyExpSummary] =
    useState<MonthlyFinanceSummary | null>(null);

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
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

  const kpis = useMemo(
    () =>
      computeFinanceKpis({
        revenues,
        expenses,
        profitLoss,
        payrollEtb: hydratedPayroll.totalEtb,
        payrollCount: hydratedPayroll.approvedCount,
      }),
    [revenues, expenses, profitLoss, hydratedPayroll]
  );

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
    loadError,
    resolveRevenueCompany,
    refreshAll,
  };
}

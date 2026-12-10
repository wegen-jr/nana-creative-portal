import {
  ExpenseRecord,
  FinanceBreakdownEntry,
  FinanceKpis,
  ProfitLossReport,
  RevenueRecord,
} from "@/types/finance";
import { pickMonetaryAmount, safeNumber, safeString } from "@/utils/apiHelpers";
import { formatEnumLabel } from "@/utils/workspaceHelpers";

/**
 * Converts an ETB amount to integer cents to eliminate IEEE-754 floating-point drift.
 */
export function toCents(value: unknown): number {
  const num = safeNumber(value, 0);
  return Math.round(num * 100);
}

/**
 * Converts integer cents back to a 2-decimal ETB number.
 */
export function fromCents(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

/**
 * Sums an array of numeric/unknown values using integer-cent precision.
 */
export function sumAmounts(values: unknown[]): number {
  const totalCents = values.reduce<number>(
    (acc, val) => acc + toCents(val),
    0
  );
  return fromCents(totalCents);
}

export function addAmounts(a: unknown, b: unknown): number {
  return fromCents(toCents(a) + toCents(b));
}

export function subtractAmounts(a: unknown, b: unknown): number {
  return fromCents(toCents(a) - toCents(b));
}

/**
 * Strict pure ETB formatter (never outputs USD or $).
 */
export function formatETB(amount: unknown): string {
  const safeVal = fromCents(toCents(amount));
  const formatted = safeVal.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ETB`;
}

/**
 * Parses a user-entered monetary string and rejects NaN, <= 0, or non-numeric input.
 */
export function parsePositiveAmount(raw: string): number | null {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return fromCents(toCents(num));
}

/**
 * Returns ISO YYYY-MM-DD startDate and endDate bounds for a given year and month (1-12).
 */
export function getMonthDateRange(
  year: number,
  month: number
): { startDate: string; endDate: string } {
  const safeYear = Number.isFinite(year) ? year : new Date().getFullYear();
  const safeMonth = Math.min(12, Math.max(1, Number.isFinite(month) ? month : 1));
  const lastDay = new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate();
  const mm = String(safeMonth).padStart(2, "0");
  const dd = String(lastDay).padStart(2, "0");
  return {
    startDate: `${safeYear}-${mm}-01`,
    endDate: `${safeYear}-${mm}-${dd}`,
  };
}

/**
 * Normalizes backend category/status breakdown objects or arrays into sorted ETB entries.
 */
export function normalizeBreakdownEntries(
  raw: unknown
): FinanceBreakdownEntry[] {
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
        const amount = fromCents(
          toCents(
            pickMonetaryAmount(obj.total, obj.totalAmount, obj.amount, obj.sum)
          )
        );
        return { label, amount };
      })
      .filter((x): x is FinanceBreakdownEntry => Boolean(x));
  }
  if (typeof raw === "object") {
    return Object.entries(raw as Record<string, unknown>).map(([k, v]) => ({
      label: formatEnumLabel(k),
      amount: fromCents(toCents(pickMonetaryAmount(v))),
    }));
  }
  return [];
}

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

export function formatPeriodLabel(year: number, month: number): string {
  const safeMonth = Math.min(12, Math.max(1, month));
  return `${MONTH_NAMES[safeMonth - 1]} ${year}`;
}

export function getNextMonthPeriod(
  year: number,
  month: number
): { year: number; month: number } {
  if (month >= 12) {
    return { year: year + 1, month: 1 };
  }
  return { year, month: month + 1 };
}

export function doesDateMatchPeriod(
  rawDate: unknown,
  year: number,
  month: number
): boolean {
  if (typeof rawDate !== "string" || !rawDate.trim()) return false;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() + 1 === month;
}

export function findClosedCycleForPeriod<
  T extends {
    periodLabel?: string;
    paidOn?: string;
    closedAt?: string;
    createdAt?: string;
  }
>(cycles: T[], year: number, month: number): T | null {
  const monthName = MONTH_NAMES[Math.min(12, Math.max(1, month)) - 1].toLowerCase();
  const shortMonth = monthName.slice(0, 3);
  const yearStr = String(year);

  for (const cycle of cycles) {
    const label = safeString(cycle.periodLabel).toLowerCase();
    if (
      label.includes(yearStr) &&
      (label.includes(monthName) || label.includes(shortMonth))
    ) {
      return cycle;
    }
    if (
      doesDateMatchPeriod(cycle.paidOn, year, month) ||
      doesDateMatchPeriod(cycle.closedAt, year, month) ||
      doesDateMatchPeriod(cycle.createdAt, year, month)
    ) {
      return cycle;
    }
  }
  return null;
}

/**
 * Computes period KPIs using backend Profit & Loss as the single source of truth
 * when available, integer-cent math, strict separation of realized vs. pending revenue,
 * paid vs. pending payroll, and zero double-counting of approved payroll.
 */
export function computeFinanceKpis(params: {
  revenues: RevenueRecord[];
  expenses: ExpenseRecord[];
  profitLoss: ProfitLossReport | null;
  paidPayrollEtb: number;
  pendingPayrollEtb: number;
  payrollCount: number;
  isMonthClosed?: boolean;
  closedCycleLabel?: string;
  closedPaidOn?: string;
}): FinanceKpis {
  const {
    revenues,
    expenses,
    profitLoss,
    paidPayrollEtb,
    pendingPayrollEtb,
    payrollCount,
    isMonthClosed = false,
    closedCycleLabel,
    closedPaidOn,
  } = params;

  const activeRevenues = revenues.filter(
    (r) => safeString(r.status).toUpperCase() !== "CANCELLED"
  );
  const activeExpenses = expenses.filter(
    (e) => safeString(e.status).toUpperCase() !== "CANCELLED"
  );

  const settledRevenueEtb = sumAmounts(
    activeRevenues
      .filter((r) => safeString(r.status).toUpperCase() === "RECEIVED")
      .map((r) => r.amount)
  );

  const pendingReceivablesEtb = sumAmounts(
    activeRevenues
      .filter((r) => {
        const st = safeString(r.status).toUpperCase();
        return (
          st === "PENDING" ||
          st === "UNPAID" ||
          st === "PARTIAL" ||
          st === "OVERDUE"
        );
      })
      .map((r) => r.amount)
  );

  const paidExpensesEtb = sumAmounts(
    activeExpenses
      .filter((e) => safeString(e.status).toUpperCase() === "PAID")
      .map((e) => e.amount)
  );

  const pendingPayablesEtb = sumAmounts(
    activeExpenses
      .filter((e) => safeString(e.status).toUpperCase() === "PENDING")
      .map((e) => e.amount)
  );

  const revSumAll = sumAmounts(activeRevenues.map((r) => r.amount));
  const expSumAll = sumAmounts(activeExpenses.map((e) => e.amount));

  const hasBackendRevenue =
    profitLoss !== null &&
    (profitLoss.totalRevenue !== undefined ||
      profitLoss.totalRevenues !== undefined ||
      profitLoss.receivedRevenue !== undefined);

  const totalRevenueEtb = hasBackendRevenue
    ? fromCents(
        toCents(
          profitLoss.totalRevenue ??
            profitLoss.totalRevenues ??
            profitLoss.receivedRevenue ??
            0
        )
      )
    : revSumAll;

  const hasBackendExpenses =
    profitLoss !== null &&
    (profitLoss.totalExpenses !== undefined ||
      profitLoss.totalExpense !== undefined ||
      profitLoss.paidExpenses !== undefined);

  const rawBackendExpensesEtb = hasBackendExpenses
    ? fromCents(
        toCents(
          profitLoss.totalExpenses ??
            profitLoss.totalExpense ??
            profitLoss.paidExpenses ??
            0
        )
      )
    : expSumAll;

  const safePaidPayrollEtb = fromCents(toCents(paidPayrollEtb));
  const safePendingPayrollEtb = fromCents(toCents(pendingPayrollEtb));
  const payrollEtb = addAmounts(safePaidPayrollEtb, safePendingPayrollEtb);

  // Check whether the backend P&L already includes payroll so we never double-count
  const backendPayrollField = pickMonetaryAmount(
    profitLoss?.payrollExpenses,
    profitLoss?.payrollTotal,
    profitLoss?.approvedPayroll
  );
  const payrollIncludedInBackendExpenses = Boolean(
    profitLoss?.includesPayroll || backendPayrollField > 0
  );

  const operationalExpensesEtb = payrollIncludedInBackendExpenses
    ? Math.max(
        0,
        subtractAmounts(
          rawBackendExpensesEtb,
          backendPayrollField || payrollEtb
        )
      )
    : rawBackendExpensesEtb;

  const totalOutflowEtb = payrollIncludedInBackendExpenses
    ? rawBackendExpensesEtb
    : addAmounts(operationalExpensesEtb, payrollEtb);

  const netOperatingBalanceEtb = subtractAmounts(
    totalRevenueEtb,
    totalOutflowEtb
  );

  // Realized Cashflow = cash actually RECEIVED minus PAID operating expenses & PAID payroll
  const realizedCashflowEtb = subtractAmounts(
    settledRevenueEtb,
    addAmounts(paidExpensesEtb, safePaidPayrollEtb)
  );

  return {
    totalRevenueEtb,
    settledRevenueEtb,
    pendingReceivablesEtb,
    operationalExpensesEtb,
    paidExpensesEtb,
    pendingPayablesEtb,
    payrollEtb,
    paidPayrollEtb: safePaidPayrollEtb,
    pendingPayrollEtb: safePendingPayrollEtb,
    payrollCount,
    payrollIncludedInBackendExpenses,
    isMonthClosed,
    closedCycleLabel,
    closedPaidOn,
    totalOutflowEtb,
    netOperatingBalanceEtb,
    realizedCashflowEtb,
  };
}

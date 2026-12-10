export type FinancePaymentMethod =
  | "CASH"
  | "BANK_TRANSFER"
  | "MOBILE_MONEY"
  | "CARD"
  | "OTHER";

export type RevenueStatus = "RECEIVED" | "PENDING" | "CANCELLED";

export type ExpenseStatus = "PAID" | "PENDING" | "CANCELLED";

export type FinanceTab = "revenue" | "expenses" | "financing";

export interface RevenueRecord {
  id: number | string;
  title: string;
  source: string;
  companyId?: string;
  amount: number;
  currency?: string;
  revenueDate: string;
  category?: string;
  paymentMethod?: FinancePaymentMethod | string;
  status: RevenueStatus | string;
  referenceNo?: string;
  receiptUrl?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateRevenueDto {
  title: string;
  source: string;
  amount: number;
  currency?: string;
  revenueDate: string;
  category?: string;
  paymentMethod?: FinancePaymentMethod;
  status?: RevenueStatus;
  referenceNo?: string;
  receiptUrl?: string;
  notes?: string;
}

export type UpdateRevenueDto = Partial<CreateRevenueDto>;

export interface RevenueFilterParams {
  status?: RevenueStatus | string;
  category?: string;
  startDate?: string;
  endDate?: string;
}

export interface ExpenseRecord {
  id: number | string;
  title: string;
  vendor: string;
  amount: number;
  currency?: string;
  expenseDate: string;
  category?: string;
  paymentMethod?: FinancePaymentMethod | string;
  status: ExpenseStatus | string;
  referenceNo?: string;
  receiptUrl?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateExpenseDto {
  title: string;
  vendor: string;
  amount: number;
  currency?: string;
  expenseDate: string;
  category?: string;
  paymentMethod?: FinancePaymentMethod;
  status?: ExpenseStatus;
  referenceNo?: string;
  receiptUrl?: string;
  notes?: string;
}

export type UpdateExpenseDto = Partial<CreateExpenseDto>;

export interface ExpenseFilterParams {
  status?: ExpenseStatus | string;
  category?: string;
  vendor?: string;
  startDate?: string;
  endDate?: string;
}

export interface FinanceBreakdownItem {
  category?: string;
  status?: string;
  name?: string;
  label?: string;
  total?: number;
  totalAmount?: number;
  amount?: number;
  sum?: number;
  count?: number;
}

export interface MonthlyFinanceSummary {
  year?: number;
  month?: number;
  totalRevenue?: number;
  totalExpense?: number;
  totalExpenses?: number;
  totalAmount?: number;
  receivedAmount?: number;
  pendingAmount?: number;
  paidAmount?: number;
  count?: number;
  byCategory?: FinanceBreakdownItem[] | Record<string, number>;
  months?: Array<Record<string, unknown>>;
}

export interface ProfitLossReport {
  year?: number;
  month?: number;
  totalRevenue?: number;
  totalRevenues?: number;
  receivedRevenue?: number;
  pendingRevenue?: number;
  totalExpense?: number;
  totalExpenses?: number;
  paidExpenses?: number;
  pendingExpenses?: number;
  payrollExpenses?: number;
  payrollTotal?: number;
  approvedPayroll?: number;
  includesPayroll?: boolean;
  netProfit?: number;
  profit?: number;
  netBalance?: number;
  profitMarginPercent?: number;
  revenueByCategory?: FinanceBreakdownItem[] | Record<string, number>;
  expenseByCategory?: FinanceBreakdownItem[] | Record<string, number>;
  months?: Array<Record<string, unknown>>;
}

export interface FinanceBreakdownEntry {
  label: string;
  amount: number;
}

export interface FinanceKpis {
  totalRevenueEtb: number;
  settledRevenueEtb: number;
  pendingReceivablesEtb: number;
  operationalExpensesEtb: number;
  paidExpensesEtb: number;
  pendingPayablesEtb: number;
  payrollEtb: number;
  paidPayrollEtb: number;
  pendingPayrollEtb: number;
  payrollCount: number;
  payrollIncludedInBackendExpenses: boolean;
  isMonthClosed: boolean;
  closedCycleLabel?: string;
  closedPaidOn?: string;
  totalOutflowEtb: number;
  netOperatingBalanceEtb: number;
  realizedCashflowEtb: number;
}

export type FinanceDetailsContext =
  | { kind: "revenue"; record: RevenueRecord; clientName: string }
  | { kind: "expense"; record: ExpenseRecord };

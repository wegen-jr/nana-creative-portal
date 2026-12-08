import apiClient from "./apiClient";
import {
  CreateExpenseDto,
  CreateRevenueDto,
  ExpenseFilterParams,
  ExpenseRecord,
  MonthlyFinanceSummary,
  ProfitLossReport,
  RevenueFilterParams,
  RevenueRecord,
  UpdateExpenseDto,
  UpdateRevenueDto,
} from "@/types/api.types";
import { unwrapItem, unwrapList } from "@/utils/apiHelpers";

/**
 * Finance & Accounting Service wired strictly to live Swagger endpoints:
 * - /revenues, /revenues/{id}, /revenues/summary/monthly
 * - /expenses, /expenses/{id}, /expenses/summary/monthly
 * - /finance/profit-loss
 */
export const financeService = {
  // ---- REVENUES ----
  async getRevenues(params?: RevenueFilterParams): Promise<RevenueRecord[]> {
    const cleanParams: Record<string, string> = {};
    if (params?.status) cleanParams.status = params.status;
    if (params?.category?.trim()) cleanParams.category = params.category.trim();
    if (params?.startDate) cleanParams.startDate = params.startDate;
    if (params?.endDate) cleanParams.endDate = params.endDate;

    const response = await apiClient.get<unknown>("/revenues", {
      params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    });
    return unwrapList<RevenueRecord>(response.data);
  },

  async getRevenueById(id: string | number): Promise<RevenueRecord> {
    const response = await apiClient.get<unknown>(`/revenues/${id}`);
    return unwrapItem<RevenueRecord>(response.data);
  },

  async createRevenue(dto: CreateRevenueDto): Promise<RevenueRecord> {
    const response = await apiClient.post<unknown>("/revenues", {
      ...dto,
      currency: dto.currency || "ETB",
    });
    return unwrapItem<RevenueRecord>(response.data);
  },

  async updateRevenue(
    id: string | number,
    dto: UpdateRevenueDto
  ): Promise<RevenueRecord> {
    const response = await apiClient.patch<unknown>(`/revenues/${id}`, dto);
    return unwrapItem<RevenueRecord>(response.data);
  },

  async deleteRevenue(id: string | number): Promise<unknown> {
    const response = await apiClient.delete<unknown>(`/revenues/${id}`);
    return response.data;
  },

  async getMonthlyRevenueSummary(
    year?: number,
    month?: number
  ): Promise<MonthlyFinanceSummary> {
    const params: Record<string, number> = {};
    if (year) params.year = year;
    if (month) params.month = month;

    const response = await apiClient.get<unknown>("/revenues/summary/monthly", {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
    return unwrapItem<MonthlyFinanceSummary>(response.data);
  },

  // ---- EXPENSES ----
  async getExpenses(params?: ExpenseFilterParams): Promise<ExpenseRecord[]> {
    const cleanParams: Record<string, string> = {};
    if (params?.status) cleanParams.status = params.status;
    if (params?.category?.trim()) cleanParams.category = params.category.trim();
    if (params?.vendor?.trim()) cleanParams.vendor = params.vendor.trim();
    if (params?.startDate) cleanParams.startDate = params.startDate;
    if (params?.endDate) cleanParams.endDate = params.endDate;

    const response = await apiClient.get<unknown>("/expenses", {
      params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    });
    return unwrapList<ExpenseRecord>(response.data);
  },

  async getExpenseById(id: string | number): Promise<ExpenseRecord> {
    const response = await apiClient.get<unknown>(`/expenses/${id}`);
    return unwrapItem<ExpenseRecord>(response.data);
  },

  async createExpense(dto: CreateExpenseDto): Promise<ExpenseRecord> {
    const response = await apiClient.post<unknown>("/expenses", {
      ...dto,
      currency: dto.currency || "ETB",
    });
    return unwrapItem<ExpenseRecord>(response.data);
  },

  async updateExpense(
    id: string | number,
    dto: UpdateExpenseDto
  ): Promise<ExpenseRecord> {
    const response = await apiClient.patch<unknown>(`/expenses/${id}`, dto);
    return unwrapItem<ExpenseRecord>(response.data);
  },

  async deleteExpense(id: string | number): Promise<unknown> {
    const response = await apiClient.delete<unknown>(`/expenses/${id}`);
    return response.data;
  },

  async getMonthlyExpenseSummary(
    year?: number,
    month?: number
  ): Promise<MonthlyFinanceSummary> {
    const params: Record<string, number> = {};
    if (year) params.year = year;
    if (month) params.month = month;

    const response = await apiClient.get<unknown>("/expenses/summary/monthly", {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
    return unwrapItem<MonthlyFinanceSummary>(response.data);
  },

  // ---- PROFIT & LOSS ----
  async getProfitLoss(
    year?: number,
    month?: number
  ): Promise<ProfitLossReport> {
    const params: Record<string, number> = {};
    if (year) params.year = year;
    if (month) params.month = month;

    const response = await apiClient.get<unknown>("/finance/profit-loss", {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
    return unwrapItem<ProfitLossReport>(response.data);
  },
};

export default financeService;

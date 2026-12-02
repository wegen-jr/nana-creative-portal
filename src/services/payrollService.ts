import apiClient from "./apiClient";
import {
  ClosePayrollCycleDto,
  CurrentPayrollCycleResponse,
  PayrollClientGroup,
  PayrollCycle,
  PayrollStaffGroup,
  PayrollTaskItem,
} from "@/types/api.types";
import { safeNumber, unwrapItem, unwrapList } from "@/utils/apiHelpers";

function normalizeTaskItem(item: Partial<PayrollTaskItem>): PayrollTaskItem {
  return {
    taskId: item.taskId || "",
    title: item.title || "Approved Deliverable",
    companyId: item.companyId,
    companyName: item.companyName,
    staffId: item.staffId,
    staffName: item.staffName,
    staffEmail: item.staffEmail,
    rateUsd: safeNumber(item.rateUsd),
    rateEtb:
      item.rateEtb !== undefined && item.rateEtb !== null
        ? safeNumber(item.rateEtb)
        : undefined,
    approvedAt: item.approvedAt,
    status: item.status,
  };
}

function normalizePayrollCycle(raw: Partial<PayrollCycle>): PayrollCycle {
  return {
    id: raw.id || "",
    periodLabel: raw.periodLabel || "Payroll Cycle",
    etbRate: safeNumber(raw.etbRate, 130),
    totalUsd: safeNumber(raw.totalUsd),
    totalEtb: safeNumber(raw.totalEtb),
    paidOn: raw.paidOn || raw.closedAt || raw.createdAt || "",
    closedAt: raw.closedAt,
    createdAt: raw.createdAt,
    tasks: Array.isArray(raw.tasks) ? raw.tasks.map(normalizeTaskItem) : [],
  };
}

function normalizeCurrentPayroll(
  raw: Record<string, unknown>,
  fallbackEtbRate = 130
): CurrentPayrollCycleResponse {
  const etbRate = safeNumber(raw.etbRate, fallbackEtbRate);
  const totalUsd = safeNumber(raw.totalUsd);
  const totalEtb = safeNumber(raw.totalEtb, totalUsd * etbRate);

  const rawByStaff = Array.isArray(raw.byStaff)
    ? (raw.byStaff as Partial<PayrollStaffGroup>[])
    : [];
  const byStaff: PayrollStaffGroup[] = rawByStaff.map((s) => ({
    staffId: s.staffId || "unassigned",
    staffName: s.staffName || "Assigned Creator",
    staffEmail: s.staffEmail,
    role: s.role,
    taskCount: safeNumber(s.taskCount, Array.isArray(s.tasks) ? s.tasks.length : 0),
    totalUsd: safeNumber(s.totalUsd),
    totalEtb: safeNumber(s.totalEtb, safeNumber(s.totalUsd) * etbRate),
    tasks: Array.isArray(s.tasks) ? s.tasks.map(normalizeTaskItem) : [],
  }));

  const rawByClient = Array.isArray(raw.byClient)
    ? (raw.byClient as Partial<PayrollClientGroup>[])
    : [];
  const byClient: PayrollClientGroup[] = rawByClient.map((c) => ({
    companyId: c.companyId || "unassigned",
    companyName: c.companyName || "Client Account",
    taskCount: safeNumber(c.taskCount, Array.isArray(c.tasks) ? c.tasks.length : 0),
    totalUsd: safeNumber(c.totalUsd),
    totalEtb: safeNumber(c.totalEtb, safeNumber(c.totalUsd) * etbRate),
    tasks: Array.isArray(c.tasks) ? c.tasks.map(normalizeTaskItem) : [],
  }));

  const tasks = Array.isArray(raw.tasks)
    ? (raw.tasks as Partial<PayrollTaskItem>[]).map(normalizeTaskItem)
    : [];

  return {
    ...raw,
    message: typeof raw.message === "string" ? raw.message : undefined,
    periodLabel: typeof raw.periodLabel === "string" ? raw.periodLabel : undefined,
    etbRate,
    totalUsd,
    totalEtb,
    totalApprovedTasks:
      raw.totalApprovedTasks !== undefined
        ? safeNumber(raw.totalApprovedTasks)
        : undefined,
    byStaff,
    byClient,
    tasks,
  };
}

/**
 * Payroll Service consuming /payroll endpoints.
 */
export const payrollService = {
  async getCurrentCycle(etbRate = 130): Promise<CurrentPayrollCycleResponse> {
    const response = await apiClient.get<unknown>("/payroll/current", {
      params: etbRate ? { etbRate } : undefined,
    });
    const unwrapped = unwrapItem<Record<string, unknown>>(response.data) || {};
    return normalizeCurrentPayroll(unwrapped, etbRate);
  },

  async closeCycle(dto: ClosePayrollCycleDto): Promise<PayrollCycle> {
    const response = await apiClient.post<unknown>("/payroll/close", {
      periodLabel: dto.periodLabel.trim(),
      etbRate: safeNumber(dto.etbRate, 130),
      paidOn: dto.paidOn,
    });
    return normalizePayrollCycle(unwrapItem<Partial<PayrollCycle>>(response.data) || {});
  },

  async getPayrollHistory(): Promise<PayrollCycle[]> {
    const response = await apiClient.get<unknown>("/payroll/history");
    return unwrapList<Partial<PayrollCycle>>(response.data).map(normalizePayrollCycle);
  },

  async getCycleById(id: string): Promise<PayrollCycle> {
    const response = await apiClient.get<unknown>(`/payroll/${id}`);
    return normalizePayrollCycle(unwrapItem<Partial<PayrollCycle>>(response.data) || {});
  },
};

export default payrollService;

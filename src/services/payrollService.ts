import apiClient from "./apiClient";
import {
  ClosePayrollCycleDto,
  CurrentPayrollCycleResponse,
  PayrollClientGroup,
  PayrollCycle,
  PayrollStaffGroup,
  PayrollTaskItem,
} from "@/types/api.types";
import {
  pickMonetaryAmount,
  safeNumber,
  unwrapItem,
  unwrapList,
} from "@/utils/apiHelpers";
import { pickDirectEtbFromRecord } from "@/utils/payrollHydration";

function normalizeTaskItem(
  item: Partial<PayrollTaskItem>,
  cycleEtbRateHint = 1
): PayrollTaskItem {
  const directEtb = pickDirectEtbFromRecord(
    item as Record<string, unknown>,
    cycleEtbRateHint
  );
  return {
    ...item,
    taskId: item.taskId || "",
    title: item.title || "Approved Deliverable",
    companyId: item.companyId,
    companyName: item.companyName,
    staffId: item.staffId,
    staffName: item.staffName,
    staffEmail: item.staffEmail,
    serviceId: item.serviceId,
    serviceName: item.serviceName,
    serviceCode: item.serviceCode,
    tierId: item.tierId,
    tierName: item.tierName,
    rateUsd: directEtb,
    rateEtb: directEtb,
    approvedAt: item.approvedAt,
    status: item.status,
  };
}

function normalizePayrollCycle(raw: Partial<PayrollCycle>): PayrollCycle {
  const etbRateHint = safeNumber(raw.etbRate, 1);
  const directTotal = pickDirectEtbFromRecord(
    raw as Record<string, unknown>,
    etbRateHint
  );
  return {
    id: raw.id || "",
    periodLabel: raw.periodLabel || "Payroll Cycle",
    etbRate: 1,
    totalUsd: directTotal,
    totalEtb: directTotal,
    paidOn: raw.paidOn || raw.closedAt || raw.createdAt || "",
    closedAt: raw.closedAt,
    createdAt: raw.createdAt,
    tasks: Array.isArray(raw.tasks)
      ? raw.tasks.map((t) => normalizeTaskItem(t, etbRateHint))
      : [],
  };
}

function normalizeCurrentPayroll(
  raw: Record<string, unknown>
): CurrentPayrollCycleResponse {
  const etbRateHint = safeNumber(raw.etbRate, 1);
  const directTotalEtb = pickDirectEtbFromRecord(raw, etbRateHint);

  const rawByStaff = Array.isArray(raw.byStaff)
    ? (raw.byStaff as Partial<PayrollStaffGroup>[])
    : [];
  const byStaff: PayrollStaffGroup[] = rawByStaff.map((s) => {
    const groupEtb = pickDirectEtbFromRecord(
      s as Record<string, unknown>,
      etbRateHint
    );
    return {
      ...s,
      staffId: s.staffId || "",
      staffName: s.staffName || "",
      staffEmail: s.staffEmail,
      role: s.role,
      taskCount: safeNumber(
        s.taskCount,
        Array.isArray(s.tasks) ? s.tasks.length : 0
      ),
      totalUsd: groupEtb,
      totalEtb: groupEtb,
      tasks: Array.isArray(s.tasks)
        ? s.tasks.map((t) => normalizeTaskItem(t, etbRateHint))
        : [],
    };
  });

  const rawByClient = Array.isArray(raw.byClient)
    ? (raw.byClient as Partial<PayrollClientGroup>[])
    : [];
  const byClient: PayrollClientGroup[] = rawByClient.map((c) => {
    const groupEtb = pickDirectEtbFromRecord(
      c as Record<string, unknown>,
      etbRateHint
    );
    return {
      ...c,
      companyId: c.companyId || "",
      companyName: c.companyName || "",
      taskCount: safeNumber(
        c.taskCount,
        Array.isArray(c.tasks) ? c.tasks.length : 0
      ),
      totalUsd: groupEtb,
      totalEtb: groupEtb,
      tasks: Array.isArray(c.tasks)
        ? c.tasks.map((t) => normalizeTaskItem(t, etbRateHint))
        : [],
    };
  });

  const tasks = Array.isArray(raw.tasks)
    ? (raw.tasks as Partial<PayrollTaskItem>[]).map((t) =>
        normalizeTaskItem(t, etbRateHint)
      )
    : [];

  return {
    ...raw,
    message: typeof raw.message === "string" ? raw.message : undefined,
    periodLabel: typeof raw.periodLabel === "string" ? raw.periodLabel : undefined,
    etbRate: 1,
    totalUsd: directTotalEtb,
    totalEtb: directTotalEtb,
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
 * Payroll Service consuming /payroll endpoints directly in ETB (zero USD conversion).
 */
export const payrollService = {
  async getCurrentCycle(): Promise<CurrentPayrollCycleResponse> {
    // Pass etbRate=1 so backend keeps all ETB totals 1:1 without multiplying by 130
    const response = await apiClient.get<unknown>("/payroll/current", {
      params: { etbRate: 1 },
    });
    const unwrapped = unwrapItem<Record<string, unknown>>(response.data) || {};
    return normalizeCurrentPayroll(unwrapped);
  },

  async closeCycle(dto: ClosePayrollCycleDto): Promise<PayrollCycle> {
    const response = await apiClient.post<unknown>("/payroll/close", {
      periodLabel: dto.periodLabel.trim(),
      etbRate: pickMonetaryAmount(dto.etbRate) || 1,
      paidOn: dto.paidOn,
    });
    return normalizePayrollCycle(
      unwrapItem<Partial<PayrollCycle>>(response.data) || {}
    );
  },

  async getPayrollHistory(): Promise<PayrollCycle[]> {
    const response = await apiClient.get<unknown>("/payroll/history");
    return unwrapList<Partial<PayrollCycle>>(response.data).map(
      normalizePayrollCycle
    );
  },

  async getCycleById(id: string): Promise<PayrollCycle> {
    const response = await apiClient.get<unknown>(`/payroll/${id}`);
    return normalizePayrollCycle(
      unwrapItem<Partial<PayrollCycle>>(response.data) || {}
    );
  },
};

export default payrollService;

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

function asObj(val: unknown): Record<string, unknown> | undefined {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : undefined;
}

function firstStr(...candidates: unknown[]): string {
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return "";
}

function normalizeTaskItem(
  item: Partial<PayrollTaskItem>,
  cycleEtbRateHint = 1
): PayrollTaskItem {
  const raw = item as Record<string, unknown>;
  const taskObj = asObj(raw.task) || asObj(raw.parentTask);
  const userObj =
    asObj(raw.user) ||
    asObj(raw.creator) ||
    asObj(raw.assignedTo) ||
    asObj(raw.staff) ||
    asObj(raw.submittedBy);
  const compObj = asObj(raw.company) || asObj(raw.client);
  const serviceObj = asObj(raw.service);
  const tierObj = asObj(raw.tier) || asObj(raw.pricingTier);

  const directEtb = pickDirectEtbFromRecord(raw, cycleEtbRateHint);

  return {
    ...item,
    taskId: firstStr(raw.taskId, taskObj?.id, raw.id),
    title: firstStr(raw.title, raw.taskTitle, taskObj?.title, raw.name),
    companyId: firstStr(raw.companyId, compObj?.id, taskObj?.companyId) || undefined,
    companyName:
      firstStr(raw.companyName, compObj?.companyName, compObj?.name) || undefined,
    staffId:
      firstStr(
        raw.staffId,
        raw.userId,
        raw.creatorId,
        raw.assignedToId,
        raw.submittedById,
        userObj?.id,
        taskObj?.assignedToId,
        taskObj?.userId
      ) || undefined,
    staffName:
      firstStr(
        raw.staffName,
        raw.creatorName,
        raw.fullName,
        userObj?.fullName,
        userObj?.name,
        userObj?.username
      ) || undefined,
    staffEmail:
      firstStr(raw.staffEmail, raw.email, userObj?.email) || undefined,
    serviceId: firstStr(raw.serviceId, serviceObj?.id, taskObj?.serviceId) || undefined,
    serviceName: firstStr(raw.serviceName, serviceObj?.name) || undefined,
    serviceCode: firstStr(raw.serviceCode, serviceObj?.code) || undefined,
    tierId: firstStr(raw.tierId, tierObj?.id, taskObj?.tierId) || undefined,
    tierName: firstStr(raw.tierName, tierObj?.name) || undefined,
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
  const rawRecord = raw as Record<string, unknown>;
  const rawTasks = Array.isArray(raw.tasks)
    ? raw.tasks
    : Array.isArray(rawRecord.items)
    ? (rawRecord.items as Partial<PayrollTaskItem>[])
    : Array.isArray(rawRecord.deliverables)
    ? (rawRecord.deliverables as Partial<PayrollTaskItem>[])
    : [];

  return {
    id: raw.id || "",
    periodLabel: raw.periodLabel || "",
    etbRate: 1,
    totalUsd: directTotal,
    totalEtb: directTotal,
    paidOn: raw.paidOn || raw.closedAt || raw.createdAt || "",
    closedAt: raw.closedAt,
    createdAt: raw.createdAt,
    tasks: rawTasks.map((t) => normalizeTaskItem(t, etbRateHint)),
  };
}

function normalizeCurrentPayroll(
  raw: Record<string, unknown>
): CurrentPayrollCycleResponse {
  const etbRateHint = safeNumber(raw.etbRate, 1);
  const directTotalEtb = pickDirectEtbFromRecord(raw, etbRateHint);

  const rawByStaff = (
    Array.isArray(raw.byStaff)
      ? raw.byStaff
      : Array.isArray(raw.staffBreakdown)
      ? raw.staffBreakdown
      : Array.isArray(raw.staff)
      ? raw.staff
      : []
  ) as Record<string, unknown>[];

  const byStaff: PayrollStaffGroup[] = rawByStaff.map((s) => {
    const userObj = asObj(s.user) || asObj(s.creator) || asObj(s.staff);
    const groupEtb = pickDirectEtbFromRecord(s, etbRateHint);
    const rawGroupTasks = Array.isArray(s.tasks)
      ? s.tasks
      : Array.isArray(s.items)
      ? s.items
      : Array.isArray(s.deliverables)
      ? s.deliverables
      : [];

    const staffId = firstStr(
      s.staffId,
      s.userId,
      s.creatorId,
      userObj?.id,
      s.id
    );
    const staffName = firstStr(
      s.staffName,
      s.fullName,
      s.name,
      s.username,
      userObj?.fullName,
      userObj?.name,
      userObj?.username
    );
    const staffEmail = firstStr(s.staffEmail, s.email, userObj?.email);

    return {
      ...(s as unknown as Partial<PayrollStaffGroup>),
      staffId,
      staffName,
      staffEmail: staffEmail || undefined,
      role: typeof s.role === "string" ? s.role : undefined,
      taskCount: safeNumber(s.taskCount, rawGroupTasks.length),
      totalUsd: groupEtb,
      totalEtb: groupEtb,
      tasks: (rawGroupTasks as Partial<PayrollTaskItem>[]).map((t) =>
        normalizeTaskItem(
          {
            ...t,
            staffId: t.staffId || staffId,
            staffName: t.staffName || staffName,
            staffEmail: t.staffEmail || staffEmail || undefined,
          },
          etbRateHint
        )
      ),
    };
  });

  const rawByClient = (
    Array.isArray(raw.byClient)
      ? raw.byClient
      : Array.isArray(raw.clientBreakdown)
      ? raw.clientBreakdown
      : Array.isArray(raw.clients)
      ? raw.clients
      : []
  ) as Record<string, unknown>[];

  const byClient: PayrollClientGroup[] = rawByClient.map((c) => {
    const compObj = asObj(c.company) || asObj(c.client);
    const groupEtb = pickDirectEtbFromRecord(c, etbRateHint);
    const rawGroupTasks = Array.isArray(c.tasks)
      ? c.tasks
      : Array.isArray(c.items)
      ? c.items
      : Array.isArray(c.deliverables)
      ? c.deliverables
      : [];

    const companyId = firstStr(c.companyId, compObj?.id, c.id);
    const companyName = firstStr(
      c.companyName,
      c.name,
      compObj?.companyName,
      compObj?.name
    );

    return {
      ...(c as unknown as Partial<PayrollClientGroup>),
      companyId,
      companyName,
      taskCount: safeNumber(c.taskCount, rawGroupTasks.length),
      totalUsd: groupEtb,
      totalEtb: groupEtb,
      tasks: (rawGroupTasks as Partial<PayrollTaskItem>[]).map((t) =>
        normalizeTaskItem(
          {
            ...t,
            companyId: t.companyId || companyId,
            companyName: t.companyName || companyName,
          },
          etbRateHint
        )
      ),
    };
  });

  const rawTopTasks = (
    Array.isArray(raw.tasks)
      ? raw.tasks
      : Array.isArray(raw.items)
      ? raw.items
      : Array.isArray(raw.deliverables)
      ? raw.deliverables
      : Array.isArray(raw.breakdown)
      ? raw.breakdown
      : []
  ) as Partial<PayrollTaskItem>[];

  const tasks = rawTopTasks.map((t) => normalizeTaskItem(t, etbRateHint));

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

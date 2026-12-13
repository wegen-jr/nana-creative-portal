
import apiClient from "./apiClient";
import type { CurrentPayrollCycleResponse } from "@/types/api.types";
export interface PayrollTask {
  id: string;
  code?: string;
  title: string;
  companyId: string;
  serviceId: string;
  tierId: string;
  assignedToId: string;
  createdById?: string;
  postingDate?: string;
  postingTime?: string;
  rateEtbSnapshot: string | number;
  payrollCycleId: string | null;
  paidAt: string | null;
  rawAssetsUrl?: string;
  brief?: string;
  metadata?: unknown;
  status: string;
  isUrgent?: boolean;
  approvedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  company?: {
    id: string;
    companyName: string;
  };
  service?: {
    id: string;
    code: string;
    name: string;
  };
  tier?: {
    id: string;
    name: string;
  };
  assignedTo?: {
    id: string;
    name: string;
  };
}

export interface PayrollStaffSummary {
  userId: string;
  name: string;
  taskCount: number;
  subtotalEtb: number;
}

export interface PayrollCompanySummary {
  companyId: string;
  companyName: string;
  taskCount: number;
  subtotalEtb: number;
}

export interface CurrentPayrollResponse {
  totalTasks: number;
  totalEtb: number;
  byCompany: PayrollCompanySummary[];
  byStaff: PayrollStaffSummary[];
  tasks: PayrollTask[];
}

export interface ClosePayrollRequest {
  userId: string;
  periodLabel: string;
  paidOn: string;
  etbRate: number;
}

type UnknownRecord = Record<string, unknown>;

function unwrapResponse<T>(response: unknown): T {
  const root = response as UnknownRecord | null;

  if (!root || typeof root !== "object") {
    return response as T;
  }

  const data = root.data;

  if (data !== undefined) {
    const nested = data as UnknownRecord | null;

    if (
      nested &&
      typeof nested === "object" &&
      !Array.isArray(nested) &&
      nested.data !== undefined
    ) {
      return nested.data as T;
    }

    return data as T;
  }

  return response as T;
}

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeCurrentPayroll(payload: unknown): CurrentPayrollResponse {
  const raw = payload as UnknownRecord;

  const tasks = Array.isArray(raw.tasks)
    ? (raw.tasks as PayrollTask[])
    : [];

  const byStaff = Array.isArray(raw.byStaff)
    ? raw.byStaff.map((item) => {
        const staff = item as UnknownRecord;

        return {
          userId: String(staff.userId ?? ""),
          name: String(staff.name ?? "Unknown creator"),
          taskCount: toNumber(staff.taskCount),
          subtotalEtb: toNumber(staff.subtotalEtb),
        };
      })
    : [];

  const byCompany = Array.isArray(raw.byCompany)
    ? raw.byCompany.map((item) => {
        const company = item as UnknownRecord;

        return {
          companyId: String(company.companyId ?? ""),
          companyName: String(company.companyName ?? "Unknown company"),
          taskCount: toNumber(company.taskCount),
          subtotalEtb: toNumber(company.subtotalEtb),
        };
      })
    : [];

  return {
    totalTasks: toNumber(raw.totalTasks),
    totalEtb: toNumber(raw.totalEtb),
    byStaff,
    byCompany,
    tasks,
  };
}

function extractArray(payload: unknown): UnknownRecord[] {
  if (Array.isArray(payload)) {
    return payload as UnknownRecord[];
  }

  if (!payload || typeof payload !== "object") {
    return [];
  }

  const root = payload as UnknownRecord;

  if (Array.isArray(root.items)) return root.items as UnknownRecord[];
  if (Array.isArray(root.data)) return root.data as UnknownRecord[];
  if (Array.isArray(root.history)) return root.history as UnknownRecord[];
  if (Array.isArray(root.payrolls)) return root.payrolls as UnknownRecord[];
  if (Array.isArray(root.tasks)) return root.tasks as UnknownRecord[];

  return [];
}

export const payrollService = {
   async getCurrentPayroll(): Promise<CurrentPayrollResponse> {
    const response = await apiClient.get<unknown>("/payroll/current");

    return normalizeCurrentPayroll(
      unwrapResponse<unknown>(response.data)
    );
  },

  async getCurrentCycle(): Promise<CurrentPayrollCycleResponse | null> {
    const response = await apiClient.get<unknown>("/payroll/current");

    const payload = unwrapResponse<unknown>(response.data);

    if (!payload || typeof payload !== "object") {
      return null;
    }

    return payload as CurrentPayrollCycleResponse;
  },

  async closePayroll(
    payload: ClosePayrollRequest
  ): Promise<unknown> {
    if (!payload.userId) {
      throw new Error("A creator must be selected.");
    }

    if (!payload.periodLabel) {
      throw new Error("Payroll period is required.");
    }

    if (!payload.paidOn) {
      throw new Error("Payment date is required.");
    }

    if (!Number.isFinite(payload.etbRate) || payload.etbRate <= 0) {
      throw new Error("Payment amount must be greater than zero.");
    }

    const response = await apiClient.post<unknown>(
      "/payroll/close",
      payload
    );

    return unwrapResponse(response.data);
  },

  async getPayrollHistory(): Promise<UnknownRecord[]> {
    const response = await apiClient.get<unknown>("/payroll/history");

    return extractArray(unwrapResponse(response.data));
  },

  async getPaidTasks(): Promise<UnknownRecord[]> {
    const response = await apiClient.get<unknown>("/payroll/paid-tasks");

    return extractArray(unwrapResponse(response.data));
  },

  async getPayrollCycle(id: string): Promise<UnknownRecord> {
    if (!id) {
      throw new Error("Payroll cycle ID is required.");
    }

    const response = await apiClient.get<unknown>(
      `/payroll/${encodeURIComponent(id)}`
    );

    return unwrapResponse(response.data) as UnknownRecord;
  },
};

export default payrollService;

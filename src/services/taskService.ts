import apiClient from "./apiClient";
import {
  CreateTaskDto,
  Task,
  TaskStatus,
  UpdateTaskDto,
} from "@/types/api.types";
import {
  pickMonetaryAmount,
  unwrapItem,
  unwrapList,
} from "@/utils/apiHelpers";

export interface TaskQueryParams {
  companyId?: string;
  month?: string;
  status?: TaskStatus;
  isUrgent?: boolean;
}

function normalizeTask(task: Task): Task {
  const tierRate = task.tier
    ? pickMonetaryAmount(
        task.tier.defaultRateEtb,
        task.tier.rateEtb,
        task.tier.defaultRate,
        task.tier.rate,
        task.tier.price,
        task.tier.amount,
        task.tier.defaultRateUsd
      )
    : undefined;

  const taskRate = pickMonetaryAmount(
    task.rateLockedEtb,
    task.rateEtb,
    task.rateLocked,
    task.rateLockedUsd,
    task.price,
    task.amount,
    task.rate,
    task.defaultRateUsd,
    tierRate
  );

  return {
    ...task,
    rateLockedUsd: taskRate > 0 ? taskRate : task.rateLockedUsd,
    rateLockedEtb: taskRate > 0 ? taskRate : task.rateLockedEtb,
    defaultRateUsd:
      task.defaultRateUsd !== undefined && task.defaultRateUsd !== null
        ? pickMonetaryAmount(task.defaultRateUsd)
        : undefined,
    tier: task.tier
      ? {
          ...task.tier,
          defaultRateUsd: tierRate ?? 0,
          defaultRateEtb: tierRate ?? 0,
        }
      : undefined,
  };
}

/**
 * Task Service aligned with live /tasks endpoints:
 * - GET /tasks
 * - POST /tasks
 * - GET /tasks/{id}
 * - PATCH /tasks/{id}
 * - DELETE /tasks/{id}
 */
export const taskService = {
  async getAllTasks(params?: TaskQueryParams): Promise<Task[]> {
    const response = await apiClient.get<unknown>("/tasks", { params });
    return unwrapList<Task>(response.data).map(normalizeTask);
  },

  async getTaskById(id: string): Promise<Task> {
    const response = await apiClient.get<unknown>(`/tasks/${id}`);
    return normalizeTask(unwrapItem<Task>(response.data));
  },

  async createTask(dto: CreateTaskDto): Promise<Task> {
    const response = await apiClient.post<unknown>("/tasks", dto);
    return normalizeTask(unwrapItem<Task>(response.data));
  },

  async updateTask(id: string, dto: UpdateTaskDto): Promise<Task> {
    const response = await apiClient.patch<unknown>(`/tasks/${id}`, dto);
    return normalizeTask(unwrapItem<Task>(response.data));
  },

  async deleteTask(id: string): Promise<void> {
    await apiClient.delete(`/tasks/${id}`);
  },

  async toggleUrgent(id: string, isUrgent: boolean): Promise<Task> {
    return this.updateTask(id, { isUrgent });
  },
};

export default taskService;

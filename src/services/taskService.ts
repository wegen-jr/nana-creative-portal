import apiClient from "./apiClient";
import {
  CreateTaskDto,
  Task,
  TaskStatus,
  UpdateTaskDto,
} from "@/types/api.types";
import { safeNumber, unwrapItem, unwrapList } from "@/utils/apiHelpers";

export interface TaskQueryParams {
  companyId?: string;
  month?: string;
  status?: TaskStatus;
  isUrgent?: boolean;
}

function normalizeTask(task: Task): Task {
  return {
    ...task,
    rateLockedUsd:
      task.rateLockedUsd !== undefined && task.rateLockedUsd !== null
        ? safeNumber(task.rateLockedUsd)
        : undefined,
    defaultRateUsd:
      task.defaultRateUsd !== undefined && task.defaultRateUsd !== null
        ? safeNumber(task.defaultRateUsd)
        : undefined,
    tier: task.tier
      ? {
          ...task.tier,
          defaultRateUsd: safeNumber(task.tier.defaultRateUsd),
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

import apiClient from "./apiClient";
import {
  CreateFileSubmissionDto,
  CreateLinkSubmissionDto,
  DeliverableType,
  RejectSubmissionDto,
  TaskSubmission,
} from "@/types/api.types";
import { unwrapItem, unwrapList } from "@/utils/apiHelpers";

/**
 * Task Submissions Service aligned with live /tasks/{taskId}/submissions endpoints:
 * - GET /tasks/{taskId}/submissions
 * - GET /tasks/{taskId}/submissions/{id}
 * - POST /tasks/{taskId}/submissions/link
 * - POST /tasks/{taskId}/submissions/file
 * - PATCH /tasks/{taskId}/submissions/{id}/approve
 * - PATCH /tasks/{taskId}/submissions/{id}/reject
 */
function normalizeTaskId(taskId: string): string {
  return String(taskId || "")
    .trim()
    .replace(/^(cal|week|list|task)-/i, "");
}

export const taskSubmissionService = {
  async getSubmissionsByTaskId(
    taskId: string,
    deliverableType?: DeliverableType
  ): Promise<TaskSubmission[]> {
    const cleanId = normalizeTaskId(taskId);
    const response = await apiClient.get<unknown>(
      `/tasks/${cleanId}/submissions`,
      {
        params: deliverableType ? { deliverableType } : undefined,
      }
    );
    return unwrapList<TaskSubmission>(response.data);
  },

  async getSubmissionById(
    taskId: string,
    submissionId: string
  ): Promise<TaskSubmission> {
    const cleanId = normalizeTaskId(taskId);
    const response = await apiClient.get<unknown>(
      `/tasks/${cleanId}/submissions/${submissionId}`
    );
    return unwrapItem<TaskSubmission>(response.data);
  },

  async submitLink(
    taskId: string,
    dto: CreateLinkSubmissionDto
  ): Promise<TaskSubmission> {
    const cleanId = normalizeTaskId(taskId);
    const response = await apiClient.post<unknown>(
      `/tasks/${cleanId}/submissions/link`,
      {
        url: dto.url.trim(),
        notes: dto.notes?.trim() || undefined,
      }
    );
    return unwrapItem<TaskSubmission>(response.data);
  },

  async submitFile(
    taskId: string,
    payload:
      | FormData
      | { file: File | Blob; notes?: string }
      | CreateFileSubmissionDto
  ): Promise<TaskSubmission> {
    const cleanId = normalizeTaskId(taskId);
    if (typeof FormData !== "undefined" && payload instanceof FormData) {
      const response = await apiClient.post<unknown>(
        `/tasks/${cleanId}/submissions/file`,
        payload
      );
      return unwrapItem<TaskSubmission>(response.data);
    }

    if ("file" in payload && payload.file) {
      const formData = new FormData();
      formData.append("file", payload.file);
      if (payload.notes?.trim()) {
        formData.append("notes", payload.notes.trim());
      }
      const response = await apiClient.post<unknown>(
        `/tasks/${cleanId}/submissions/file`,
        formData
      );
      return unwrapItem<TaskSubmission>(response.data);
    }

    const dto = payload as CreateFileSubmissionDto;
    const response = await apiClient.post<unknown>(
      `/tasks/${cleanId}/submissions/file`,
      {
        fileKey: dto.fileKey.trim(),
        fileUrl: dto.fileUrl.trim(),
        originalName: dto.originalName.trim(),
        notes: dto.notes?.trim() || undefined,
      }
    );
    return unwrapItem<TaskSubmission>(response.data);
  },

  async approveSubmission(
    taskId: string,
    submissionId: string
  ): Promise<unknown> {
    const response = await apiClient.patch<unknown>(
      `/tasks/${taskId}/submissions/${submissionId}/approve`
    );
    return unwrapItem<unknown>(response.data);
  },

  async rejectSubmission(
    taskId: string,
    submissionId: string,
    dto: RejectSubmissionDto
  ): Promise<unknown> {
    const response = await apiClient.patch<unknown>(
      `/tasks/${taskId}/submissions/${submissionId}/reject`,
      {
        adminFeedback: dto.adminFeedback.trim(),
      }
    );
    return unwrapItem<unknown>(response.data);
  },
};

export default taskSubmissionService;

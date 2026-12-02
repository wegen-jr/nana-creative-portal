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
export const taskSubmissionService = {
  async getSubmissionsByTaskId(
    taskId: string,
    deliverableType?: DeliverableType
  ): Promise<TaskSubmission[]> {
    const response = await apiClient.get<unknown>(
      `/tasks/${taskId}/submissions`,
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
    const response = await apiClient.get<unknown>(
      `/tasks/${taskId}/submissions/${submissionId}`
    );
    return unwrapItem<TaskSubmission>(response.data);
  },

  async submitLink(
    taskId: string,
    dto: CreateLinkSubmissionDto
  ): Promise<TaskSubmission> {
    const response = await apiClient.post<unknown>(
      `/tasks/${taskId}/submissions/link`,
      {
        url: dto.url.trim(),
        notes: dto.notes?.trim() || undefined,
      }
    );
    return unwrapItem<TaskSubmission>(response.data);
  },

  async submitFile(
    taskId: string,
    dto: CreateFileSubmissionDto
  ): Promise<TaskSubmission> {
    const response = await apiClient.post<unknown>(
      `/tasks/${taskId}/submissions/file`,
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

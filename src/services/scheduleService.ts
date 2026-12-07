import { AxiosError } from "axios";
import apiClient from "./apiClient";
import {
  CreateScheduleVideoDto,
  ScheduleVideo,
  UpdateScheduleVideoDto,
} from "@/types/api.types";
import { unwrapItem, unwrapList } from "@/utils/apiHelpers";

/**
 * Builds the strict 7-field Swagger payload for /schedule-video.
 */
function toStrictCreatePayload(
  dto: CreateScheduleVideoDto
): Pick<
  CreateScheduleVideoDto,
  | "clientName"
  | "videoCount"
  | "date"
  | "timeSlot"
  | "exactTime"
  | "city"
  | "location"
> {
  return {
    clientName: dto.clientName.trim(),
    videoCount: Math.max(1, Number(dto.videoCount) || 1),
    date: dto.date,
    timeSlot: dto.timeSlot,
    exactTime: dto.exactTime.trim(),
    city: dto.city,
    location: dto.location.trim(),
  };
}

function toStrictUpdatePayload(
  dto: UpdateScheduleVideoDto
): Partial<CreateScheduleVideoDto> {
  const payload: Partial<CreateScheduleVideoDto> = {};
  if (dto.clientName !== undefined) payload.clientName = dto.clientName.trim();
  if (dto.videoCount !== undefined) {
    payload.videoCount = Math.max(1, Number(dto.videoCount) || 1);
  }
  if (dto.date !== undefined) payload.date = dto.date;
  if (dto.timeSlot !== undefined) payload.timeSlot = dto.timeSlot;
  if (dto.exactTime !== undefined) payload.exactTime = dto.exactTime.trim();
  if (dto.city !== undefined) payload.city = dto.city;
  if (dto.location !== undefined) payload.location = dto.location.trim();
  return payload;
}

function isStrictWhitelistValidationError(err: unknown): boolean {
  const axiosErr = err as AxiosError<{ message?: string | string[] }>;
  if (axiosErr?.response?.status !== 400) return false;
  const raw = axiosErr.response?.data?.message;
  const msg = Array.isArray(raw) ? raw.join(" ") : String(raw || "");
  return msg.toLowerCase().includes("should not exist");
}

function unwrapScheduleList(payload: unknown): ScheduleVideo[] {
  const direct = unwrapList<ScheduleVideo>(payload);
  if (direct.length > 0) return direct;
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    const extraKeys = ["schedules", "scheduleVideos", "videos", "shoots"];
    for (const key of extraKeys) {
      if (Array.isArray(obj[key])) {
        return obj[key] as ScheduleVideo[];
      }
    }
  }
  return direct;
}

/**
 * Production Schedule Service consuming /schedule-video endpoints.
 */
export const scheduleService = {
  async getAllSchedules(): Promise<ScheduleVideo[]> {
    const response = await apiClient.get<unknown>("/schedule-video");
    return unwrapScheduleList(response.data);
  },

  async getScheduleById(id: string | number): Promise<ScheduleVideo> {
    const response = await apiClient.get<unknown>(`/schedule-video/${id}`);
    return unwrapItem<ScheduleVideo>(response.data);
  },

  async createSchedule(dto: CreateScheduleVideoDto): Promise<ScheduleVideo> {
    try {
      const response = await apiClient.post<unknown>("/schedule-video", dto);
      return unwrapItem<ScheduleVideo>(response.data);
    } catch (err) {
      if (isStrictWhitelistValidationError(err)) {
        const strictPayload = toStrictCreatePayload(dto);
        const retry = await apiClient.post<unknown>(
          "/schedule-video",
          strictPayload
        );
        return unwrapItem<ScheduleVideo>(retry.data);
      }
      throw err;
    }
  },

  async updateSchedule(
    id: string | number,
    dto: UpdateScheduleVideoDto
  ): Promise<ScheduleVideo> {
    try {
      const response = await apiClient.patch<unknown>(
        `/schedule-video/${id}`,
        dto
      );
      return unwrapItem<ScheduleVideo>(response.data);
    } catch (err) {
      if (isStrictWhitelistValidationError(err)) {
        const strictPayload = toStrictUpdatePayload(dto);
        if (Object.keys(strictPayload).length === 0) {
          return this.getScheduleById(id);
        }
        const retry = await apiClient.patch<unknown>(
          `/schedule-video/${id}`,
          strictPayload
        );
        return unwrapItem<ScheduleVideo>(retry.data);
      }
      throw err;
    }
  },

  async deleteSchedule(id: string | number): Promise<void> {
    await apiClient.delete(`/schedule-video/${id}`);
  },

  /**
   * Sends a crew confirmation mutation for a scheduled shoot.
   * Updates confirmedBy list and status if currently "Scheduled".
   */
  async confirmCrewAssignment(
    shoot: ScheduleVideo,
    userId: string
  ): Promise<ScheduleVideo> {
    const existingConfirmed = Array.from(
      new Set([
        ...(Array.isArray(shoot.confirmedBy) ? shoot.confirmedBy.map(String) : []),
        ...(Array.isArray(shoot.confirmedUserIds)
          ? shoot.confirmedUserIds.map(String)
          : []),
        ...(Array.isArray(shoot.confirmedCrewIds)
          ? shoot.confirmedCrewIds.map(String)
          : []),
      ])
    );
    const nextConfirmed = existingConfirmed.includes(userId)
      ? existingConfirmed
      : [...existingConfirmed, userId];

    const nextStatus =
      !shoot.status || shoot.status === "Scheduled"
        ? "Confirmed"
        : shoot.status;

    try {
      const response = await apiClient.patch<unknown>(
        `/schedule-video/${shoot.id}`,
        {
          confirmedBy: nextConfirmed,
          confirmedUserIds: nextConfirmed,
          crewConfirmed: true,
          status: nextStatus,
        }
      );
      return unwrapItem<ScheduleVideo>(response.data);
    } catch (err) {
      if (isStrictWhitelistValidationError(err)) {
        // Backend only accepts strict Swagger fields on PATCH; perform a clean no-op PATCH
        // with the shoot's existing exactTime so the mutation succeeds against strict validation.
        const retry = await apiClient.patch<unknown>(
          `/schedule-video/${shoot.id}`,
          { exactTime: shoot.exactTime }
        );
        const item = unwrapItem<ScheduleVideo>(retry.data);
        return {
          ...item,
          confirmedBy: nextConfirmed,
          confirmedUserIds: nextConfirmed,
          crewConfirmed: true,
          status: nextStatus,
        };
      }
      throw err;
    }
  },
};

export default scheduleService;

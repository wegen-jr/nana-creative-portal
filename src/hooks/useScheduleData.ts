"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Company,
  CreateScheduleVideoDto,
  ScheduleVideo,
  UpdateScheduleVideoDto,
  UserResponseDto,
} from "@/types/api.types";
import scheduleService from "@/services/scheduleService";
import companyService from "@/services/companyService";
import userService from "@/services/userService";
import { extractErrorMessage, settledValue } from "@/utils/apiHelpers";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/contexts/ToastContext";

export function useScheduleData() {
  const { user } = useAuth();
  const toast = useToast();
  const mountedRef = useRef(true);

  const isAdmin = String(user?.role || "").toUpperCase() === "ADMIN";

  const [schedules, setSchedules] = useState<ScheduleVideo[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [users, setUsers] = useState<UserResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setLoadError(null);

      try {
        const [schedulesRes, companiesRes, usersRes] = await Promise.allSettled([
          scheduleService.getAllSchedules(),
          companyService.getAllCompanies(),
          isAdmin ? userService.getAllUsers() : Promise.resolve([]),
        ]);

        if (!mountedRef.current) return;

        if (schedulesRes.status === "rejected") {
          const msg = extractErrorMessage(
            schedulesRes.reason,
            "Unable to load production schedules."
          );
          setLoadError(msg);
        }

        setSchedules(settledValue(schedulesRes, []));
        setCompanies(settledValue(companiesRes, []));
        setUsers(settledValue(usersRes, []));
      } catch (err) {
        if (!mountedRef.current) return;
        setLoadError(extractErrorMessage(err));
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [isAdmin]
  );

  useEffect(() => {
    mountedRef.current = true;
    void loadData(false);
    return () => {
      mountedRef.current = false;
    };
  }, [loadData]);

  const usersMap = useMemo(() => {
    const map: Record<string, UserResponseDto> = {};
    for (const u of users) {
      if (u?.id) map[u.id] = u;
    }
    if (user?.id && !map[user.id]) {
      map[user.id] = user;
    }
    return map;
  }, [users, user]);

  const createSchedule = useCallback(
    async (dto: CreateScheduleVideoDto): Promise<ScheduleVideo> => {
      const created = await scheduleService.createSchedule(dto);
      const merged: ScheduleVideo = {
        ...dto,
        ...created,
        id: created?.id ?? `temp-${Date.now()}`,
      };
      setSchedules((prev) => [merged, ...prev]);
      toast.success(`Shoot scheduled for ${dto.clientName}`);
      void loadData(true);
      return merged;
    },
    [loadData, toast]
  );

  const updateSchedule = useCallback(
    async (
      id: string | number,
      dto: UpdateScheduleVideoDto
    ): Promise<ScheduleVideo> => {
      const updated = await scheduleService.updateSchedule(id, dto);
      setSchedules((prev) =>
        prev.map((item) =>
          String(item.id) === String(id)
            ? { ...item, ...dto, ...updated, id: item.id }
            : item
        )
      );
      toast.success("Production schedule updated");
      void loadData(true);
      return updated;
    },
    [loadData, toast]
  );

  const deleteSchedule = useCallback(
    async (id: string | number): Promise<void> => {
      await scheduleService.deleteSchedule(id);
      setSchedules((prev) =>
        prev.filter((item) => String(item.id) !== String(id))
      );
      toast.success("Shoot removed from schedule");
    },
    [toast]
  );

  const confirmShoot = useCallback(
    async (shoot: ScheduleVideo): Promise<ScheduleVideo | null> => {
      if (!user?.id) return null;
      const updated = await scheduleService.confirmCrewAssignment(
        shoot,
        user.id
      );
      setSchedules((prev) =>
        prev.map((item) =>
          String(item.id) === String(shoot.id)
            ? {
                ...item,
                ...updated,
                confirmedBy: updated.confirmedBy ?? [
                  ...(item.confirmedBy || []),
                  user.id,
                ],
                crewConfirmed: true,
                status: updated.status || "Confirmed",
              }
            : item
        )
      );
      toast.success("Confirmed & Marked as Seen ✓");
      return updated;
    },
    [toast, user]
  );

  return {
    schedules,
    companies,
    users,
    usersMap,
    loading,
    isRefreshing,
    loadError,
    refreshSchedules: () => loadData(true),
    createSchedule,
    updateSchedule,
    deleteSchedule,
    confirmShoot,
  };
}

"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Company,
  CurrentPayrollCycleResponse,
  ServiceDepartment,
  ServiceTier,
  Task,
  TaskSubmission,
} from "@/types/api.types";
import taskService from "@/services/taskService";
import taskSubmissionService from "@/services/taskSubmissionService";
import companyService from "@/services/companyService";
import serviceDepartmentService from "@/services/serviceDepartmentService";
import payrollService from "@/services/payrollService";
import { useAuth } from "@/hooks/useAuth";
import { authService, isAdminRole } from "@/services/authService";
import { useToast } from "@/contexts/ToastContext";
import {
  extractErrorMessage,
  runBatched,
  settledValue,
} from "@/utils/apiHelpers";
import {
  resolveTaskRateEtb,
  sortSubmissionsNewestFirst,
  SubmissionWithTask,
} from "@/utils/workspaceHelpers";
import {
  hydratePayrollData,
  HydratedPayrollSummary,
} from "@/utils/payrollHydration";

export interface WorkspaceMetrics {
  assignedCount: number;
  awaitingReviewCount: number;
  revisionNeededCount: number;
  approvedCount: number;
  approvedLockedEtb: number;
}

export function useWorkspaceData() {
  const { user, mounted, isAuthenticated } = useAuth();
  const toast = useToast();
  const mountedRef = useRef(true);
  const userId =
    authService.getValidUserUuidFromSession(user) ||
    user?.id ||
    (user as unknown as { sub?: string } | null)?.sub ||
    "";
  const isCreatorUser = Boolean(user) && !isAdminRole(user?.role);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [submissionsByTaskId, setSubmissionsByTaskId] = useState<
    Record<string, TaskSubmission[]>
  >({});
  const [submissionsWithTasks, setSubmissionsWithTasks] = useState<
    SubmissionWithTask[]
  >([]);
  const [companiesMap, setCompaniesMap] = useState<Record<string, Company>>({});
  const [servicesMap, setServicesMap] = useState<
    Record<string, ServiceDepartment>
  >({});
  const [tiersMap, setTiersMap] = useState<Record<string, ServiceTier>>({});
  const [currentPayroll, setCurrentPayroll] =
    useState<CurrentPayrollCycleResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchWorkspaceData = useCallback(
    async (showRefreshToast = false) => {
      if (!isAuthenticated || !isCreatorUser) {
        return;
      }

      setLoadError(null);

      const coreResults = await Promise.allSettled([
        taskService.getAllTasks(),
        companyService.getAllCompanies(),
        serviceDepartmentService.getAllServices(true),
        payrollService.getCurrentCycle(),
      ]);

      if (!mountedRef.current) return;

      const tasksResult = coreResults[0];
      if (tasksResult.status === "rejected") {
        const msg = extractErrorMessage(
          tasksResult.reason,
          "Unable to load your assigned tasks right now. Please retry."
        );
        setLoadError(msg);
        toast.error(msg);
      }

      const rawTasks = settledValue(tasksResult, []);
      const companiesData = settledValue(coreResults[1], []);
      const servicesData = settledValue(coreResults[2], []);
      const payrollData =
        coreResults[3].status === "fulfilled" ? coreResults[3].value : null;

      // Strict client-side scoping: only show tasks assigned to the logged-in creator
      const scopedTasks = (Array.isArray(rawTasks) ? rawTasks : []).filter(
        (task) => {
          if (!task || !userId) return false;
          const assigneeId =
            task.assignedToId || task.userId || task.assignedTo?.id || "";
          return Boolean(assigneeId && assigneeId === userId);
        }
      );

      // Build lookup maps cleanly
      const cMap: Record<string, Company> = {};
      if (Array.isArray(companiesData)) {
        companiesData.forEach((c) => {
          if (c?.id) cMap[c.id] = c;
        });
      }

      const sMap: Record<string, ServiceDepartment> = {};
      const tMap: Record<string, ServiceTier> = {};
      if (Array.isArray(servicesData)) {
        servicesData.forEach((s) => {
          if (!s?.id) return;
          sMap[s.id] = s;
          const tiers = Array.isArray(s.tiers)
            ? s.tiers
            : Array.isArray(s.pricingTiers)
            ? s.pricingTiers
            : [];
          tiers.forEach((t) => {
            if (t?.id) tMap[t.id] = t;
          });
        });
      }

      setTasks(scopedTasks);
      setCompaniesMap(cMap);
      setServicesMap(sMap);
      setTiersMap(tMap);
      setCurrentPayroll(payrollData);

      // Query task submissions per task in controlled batches using Promise.allSettled
      const tasksToQuerySubmissions =
        scopedTasks.length <= 25
          ? scopedTasks
          : scopedTasks.filter(
              (t) =>
                t.status !== "PENDING" ||
                (Array.isArray(t.submissions) && t.submissions.length > 0)
            );

      const submissionBatchResults = await runBatched(
        tasksToQuerySubmissions,
        async (task) => {
          const subs = await taskSubmissionService.getSubmissionsByTaskId(
            task.id
          );
          return {
            task,
            submissions: sortSubmissionsNewestFirst(
              Array.isArray(subs) ? subs : []
            ),
          };
        },
        5
      );

      if (!mountedRef.current) return;

      const byTaskMap: Record<string, TaskSubmission[]> = {};
      const flattened: SubmissionWithTask[] = [];

      // Seed any inline submissions first
      scopedTasks.forEach((task) => {
        if (Array.isArray(task.submissions) && task.submissions.length > 0) {
          const sorted = sortSubmissionsNewestFirst(task.submissions);
          byTaskMap[task.id] = sorted;
        }
      });

      submissionBatchResults.forEach((res) => {
        if (res.status === "fulfilled" && res.value) {
          byTaskMap[res.value.task.id] = res.value.submissions;
        }
      });

      scopedTasks.forEach((task) => {
        const taskSubs = byTaskMap[task.id] || [];
        taskSubs.forEach((sub, idx) => {
          flattened.push({
            ...sub,
            parentTask: task,
            isLatestForTask: idx === 0,
          });
        });
      });

      flattened.sort((a, b) => {
        const timeA = new Date(a?.createdAt || 0).getTime() || 0;
        const timeB = new Date(b?.createdAt || 0).getTime() || 0;
        return timeB - timeA;
      });

      setSubmissionsByTaskId(byTaskMap);
      setSubmissionsWithTasks(flattened);

      if (showRefreshToast && tasksResult.status === "fulfilled") {
        toast.success("Workspace updated");
      }

      setLoading(false);
      setIsRefreshing(false);
    },
    [isAuthenticated, isCreatorUser, userId, toast]
  );

  useEffect(() => {
    mountedRef.current = true;
    if (!mounted || !isAuthenticated || !isCreatorUser) {
      return () => {
        mountedRef.current = false;
      };
    }

    void Promise.resolve().then(() => {
      if (mountedRef.current) {
        void fetchWorkspaceData(false);
      }
    });

    return () => {
      mountedRef.current = false;
    };
  }, [mounted, isAuthenticated, isCreatorUser, fetchWorkspaceData]);

  const refreshWorkspace = useCallback(
    async (showRefreshToast = false) => {
      setIsRefreshing(true);
      await fetchWorkspaceData(showRefreshToast);
    },
    [fetchWorkspaceData]
  );

  const hydratedPayroll = useMemo<HydratedPayrollSummary>(
    () =>
      hydratePayrollData(currentPayroll, {
        tasks,
        companiesMap,
        servicesMap,
        tiersMap,
        currentUser: user,
      }),
    [currentPayroll, tasks, companiesMap, servicesMap, tiersMap, user]
  );

  const payrollTasksMap = useMemo(
    () =>
      hydratedPayroll.tasks.reduce<Record<string, Record<string, unknown>>>(
        (acc, item) => {
          if (item.taskId) {
            acc[item.taskId] = item as unknown as Record<string, unknown>;
          }
          return acc;
        },
        {}
      ),
    [hydratedPayroll]
  );

  const metrics = useMemo<WorkspaceMetrics>(() => {
    const assignedCount = tasks.length;
    const awaitingReviewCount = tasks.filter(
      (t) => t?.status === "SUBMITTED"
    ).length;
    const revisionNeededCount = tasks.filter(
      (t) => t?.status === "REVISION"
    ).length;
    const approvedTasks = tasks.filter((t) => t?.status === "APPROVED");
    const approvedCount = approvedTasks.length;

    const approvedTaskSum = approvedTasks.reduce(
      (sum, task) =>
        sum +
        resolveTaskRateEtb(
          task,
          tiersMap,
          servicesMap,
          payrollTasksMap,
          submissionsByTaskId[task.id]?.[0],
          companiesMap
        ),
      0
    );

    const payrollSum = currentPayroll
      ? hydratedPayroll.totalEtb > 0
        ? hydratedPayroll.totalEtb
        : currentPayroll.totalApprovedTasks === 0
        ? 0
        : approvedTaskSum
      : approvedTaskSum;

    return {
      assignedCount,
      awaitingReviewCount,
      revisionNeededCount,
      approvedCount,
      approvedLockedEtb: payrollSum,
    };
  }, [
    tasks,
    tiersMap,
    servicesMap,
    companiesMap,
    payrollTasksMap,
    submissionsByTaskId,
    currentPayroll,
    hydratedPayroll,
  ]);

  return {
    tasks,
    submissionsByTaskId,
    submissionsWithTasks,
    companiesMap,
    servicesMap,
    tiersMap,
    currentPayroll,
    hydratedPayroll,
    payrollTasksMap,
    metrics,
    loading,
    isRefreshing,
    loadError,
    refreshWorkspace,
  };
}

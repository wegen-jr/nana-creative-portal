"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import {
  Company,
  CurrentPayrollCycleResponse,
  ServiceDepartment,
  ServiceTier,
  Task,
  TaskSubmission,
} from "@/types/api.types";
import {
  useWorkspaceData,
  WorkspaceMetrics,
} from "@/hooks/useWorkspaceData";
import { SubmissionWithTask } from "@/utils/workspaceHelpers";
import { HydratedPayrollSummary } from "@/utils/payrollHydration";
import { DeliverableDetailsContext } from "@/components/common/DeliverableDetailsDrawer";

interface DrawerOptions {
  task?: Task | null;
  focusForm?: boolean;
}

interface WorkspaceContextValue {
  tasks: Task[];
  submissionsByTaskId: Record<string, TaskSubmission[]>;
  submissionsWithTasks: SubmissionWithTask[];
  companiesMap: Record<string, Company>;
  servicesMap: Record<string, ServiceDepartment>;
  tiersMap: Record<string, ServiceTier>;
  currentPayroll: CurrentPayrollCycleResponse | null;
  hydratedPayroll: HydratedPayrollSummary;
  payrollTasksMap: Record<string, Record<string, unknown>>;
  metrics: WorkspaceMetrics;
  loading: boolean;
  isRefreshing: boolean;
  loadError: string | null;
  refreshWorkspace: (showToast?: boolean) => Promise<void>;
  isSubmitDrawerOpen: boolean;
  selectedDrawerTask: Task | null;
  focusSubmissionForm: boolean;
  openSubmitDrawer: (options?: DrawerOptions) => void;
  closeSubmitDrawer: () => void;
  detailsContext: DeliverableDetailsContext | null;
  openDetailsDrawer: (ctx: DeliverableDetailsContext) => void;
  closeDetailsDrawer: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(
  undefined
);

export function WorkspaceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const workspaceData = useWorkspaceData();
  const [isSubmitDrawerOpen, setIsSubmitDrawerOpen] = useState(false);
  const [selectedDrawerTask, setSelectedDrawerTask] = useState<Task | null>(
    null
  );
  const [focusSubmissionForm, setFocusSubmissionForm] = useState(false);
  const [detailsContext, setDetailsContext] =
    useState<DeliverableDetailsContext | null>(null);

  const openSubmitDrawer = useCallback((options?: DrawerOptions) => {
    setSelectedDrawerTask(options?.task ?? null);
    setFocusSubmissionForm(Boolean(options?.focusForm));
    setIsSubmitDrawerOpen(true);
  }, []);

  const closeSubmitDrawer = useCallback(() => {
    setIsSubmitDrawerOpen(false);
    setSelectedDrawerTask(null);
    setFocusSubmissionForm(false);
  }, []);

  const openDetailsDrawer = useCallback((ctx: DeliverableDetailsContext) => {
    setDetailsContext(ctx);
  }, []);

  const closeDetailsDrawer = useCallback(() => {
    setDetailsContext(null);
  }, []);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...workspaceData,
      isSubmitDrawerOpen,
      selectedDrawerTask,
      focusSubmissionForm,
      openSubmitDrawer,
      closeSubmitDrawer,
      detailsContext,
      openDetailsDrawer,
      closeDetailsDrawer,
    }),
    [
      workspaceData,
      isSubmitDrawerOpen,
      selectedDrawerTask,
      focusSubmissionForm,
      openSubmitDrawer,
      closeSubmitDrawer,
      detailsContext,
      openDetailsDrawer,
      closeDetailsDrawer,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return ctx;
}

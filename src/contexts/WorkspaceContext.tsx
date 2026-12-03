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

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...workspaceData,
      isSubmitDrawerOpen,
      selectedDrawerTask,
      focusSubmissionForm,
      openSubmitDrawer,
      closeSubmitDrawer,
    }),
    [
      workspaceData,
      isSubmitDrawerOpen,
      selectedDrawerTask,
      focusSubmissionForm,
      openSubmitDrawer,
      closeSubmitDrawer,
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

"use client";

import { Building2, Layers } from "lucide-react";
import {
  Company,
  ServiceDepartment,
  ServiceTier,
  Task,
  TaskSubmission,
} from "@/types/api.types";
import { safeString } from "@/utils/apiHelpers";
import { resolveTaskDetails } from "@/utils/workspaceHelpers";

interface CreatorCalendarTaskCardProps {
  task: Task;
  submissions?: TaskSubmission[];
  companiesMap: Record<string, Company>;
  servicesMap: Record<string, ServiceDepartment>;
  tiersMap: Record<string, ServiceTier>;
  payrollTasksMap?: Record<string, Record<string, unknown>>;
  compact?: boolean;
  onSelect: (task: Task) => void;
}

/**
 * Compact, scannable task card for Monthly Calendar and Weekly Board views.
 * Displays only Task Title, Client Company Name, and Service Department pill.
 */
export default function CreatorCalendarTaskCard({
  task,
  submissions,
  companiesMap,
  servicesMap,
  tiersMap,
  payrollTasksMap,
  compact = false,
  onSelect,
}: CreatorCalendarTaskCardProps) {
  const info = resolveTaskDetails(
    task,
    companiesMap,
    servicesMap,
    tiersMap,
    undefined,
    payrollTasksMap,
    submissions?.[0]
  );
  const statusUpper = safeString(task.status, "PENDING").toUpperCase();

  const cardSurfaceClass =
    statusUpper === "REVISION"
      ? "border-amber-500/45 bg-amber-500/[0.07] hover:border-amber-500"
      : statusUpper === "APPROVED"
      ? "border-[#8CC63F]/45 bg-[#0B3B24]/[0.04] dark:bg-[#8CC63F]/[0.08] hover:border-[#8CC63F]"
      : task.isUrgent
      ? "border-red-500/35 bg-red-500/[0.04] hover:border-red-500/70"
      : "border-border-subtle bg-bg-app/70 dark:bg-bg-app/60 hover:border-[#8CC63F] hover:bg-bg-surface";

  return (
    <button
      type="button"
      onClick={() => onSelect(task)}
      className={`w-full min-h-[44px] text-left rounded-xl border transition-all cursor-pointer shadow-xs hover:shadow-md flex flex-col gap-1 ${
        compact ? "p-2" : "p-2.5"
      } ${cardSurfaceClass}`}
    >
      {/* 1. Task Title (bold, single-line truncate) */}
      <span
        className={`font-bold text-text-primary leading-snug truncate w-full block ${
          compact ? "text-[11px]" : "text-xs"
        }`}
      >
        {safeString(task.title, "Untitled Task")}
      </span>

      {/* 2. Client Company Name (subtle secondary line with building icon) */}
      <div className="flex items-center gap-1 text-[11px] text-gray-600 dark:text-gray-300 min-w-0 w-full">
        <Building2 className="w-3 h-3 text-[#8CC63F] shrink-0" />
        <span className="font-medium truncate">{info.companyName}</span>
      </div>

      {/* 3. Task Category (compact Service Department pill) */}
      <div className="flex items-center w-full pt-0.5">
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold max-w-full truncate ${info.assetProfile.badgeClass}`}
        >
          <Layers className="w-2.5 h-2.5 shrink-0" />
          <span className="truncate">{info.assetProfile.departmentName}</span>
        </span>
      </div>
    </button>
  );
}

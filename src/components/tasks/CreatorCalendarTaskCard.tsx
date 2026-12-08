"use client";

import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Layers,
  RotateCcw,
} from "lucide-react";
import {
  Company,
  ServiceDepartment,
  ServiceTier,
  Task,
  TaskSubmission,
} from "@/types/api.types";
import { formatEtb, safeString } from "@/utils/apiHelpers";
import { getTaskStatusMeta, resolveTaskDetails } from "@/utils/workspaceHelpers";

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
 * Luxury Production Schedule–styled task card for Monthly Calendar, Weekly Board,
 * Mobile Agenda, and Unscheduled strips.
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
  const statusMeta = getTaskStatusMeta(task.status);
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
      className={`w-full min-h-[44px] text-left rounded-xl border transition-all cursor-pointer shadow-xs hover:shadow-md flex flex-col gap-1.5 ${
        compact ? "p-2" : "p-3"
      } ${cardSurfaceClass}`}
    >
      {/* Top Row: Task Title + Urgent Badge */}
      <div className="flex items-start justify-between gap-1.5 w-full">
        <span
          className={`font-extrabold text-text-primary leading-snug line-clamp-2 ${
            compact ? "text-[11px]" : "text-xs"
          }`}
        >
          {safeString(task.title, "Untitled Task")}
        </span>
        {task.isUrgent && (
          <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-red-500/15 text-red-500 border border-red-500/25">
            <AlertTriangle className="w-2.5 h-2.5" />
            <span>URGENT</span>
          </span>
        )}
      </div>

      {/* Client Company */}
      <div className="flex items-center gap-1 text-[11px] text-gray-600 dark:text-gray-300 min-w-0 w-full">
        <Building2 className="w-3 h-3 text-[#8CC63F] shrink-0" />
        <span className="font-semibold truncate">{info.companyName}</span>
      </div>

      {/* Service Department & Pricing Tier */}
      <div className="flex items-center gap-1 flex-wrap w-full">
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold max-w-full truncate ${info.assetProfile.badgeClass}`}
        >
          <Layers className="w-2.5 h-2.5 shrink-0" />
          <span className="truncate">{info.assetProfile.departmentName}</span>
        </span>
        {info.tierName !== "—" && (
          <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 truncate">
            {info.tierName}
          </span>
        )}
      </div>

      {/* Bottom Row: Locked ETB Rate + Color-Coded Status Pill */}
      <div className="pt-1.5 mt-0.5 border-t border-border-subtle/70 flex items-center justify-between gap-1.5 flex-wrap w-full">
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-mono font-bold text-[10px] shrink-0">
          <Banknote className="w-3 h-3" />
          <span>{formatEtb(info.rateEtb)}</span>
        </span>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${statusMeta.pillClass}`}
        >
          {statusUpper === "APPROVED" && <CheckCircle2 className="w-2.5 h-2.5" />}
          {statusUpper === "SUBMITTED" && <Clock className="w-2.5 h-2.5" />}
          {statusUpper === "REVISION" && <RotateCcw className="w-2.5 h-2.5" />}
          <span>{statusMeta.label}</span>
        </span>
      </div>
    </button>
  );
}

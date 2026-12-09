"use client";

import { useState, useMemo } from "react";
import {
  Search,
  RefreshCw,
  ClipboardCheck,
  Clock,
  RotateCcw,
  CheckCircle2,
  ExternalLink,
  FileText,
  Building2,
  Banknote,
  Eye,
  Video,
  Send,
  AlertCircle,
  Download,
} from "lucide-react";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useToast } from "@/contexts/ToastContext";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import PdfPreviewModal from "@/components/common/PdfPreviewModal";
import { formatEtb, safeDateTime, safeString } from "@/utils/apiHelpers";
import {
  downloadDeliverableFile,
  getDynamicDeliverableTypeOptions,
  getDynamicTaskStatusOptions,
  getSubmissionMedia,
  getTaskStatusMeta,
  resolveTaskDetails,
} from "@/utils/workspaceHelpers";

export default function MySubmissionsPage() {
  const {
    submissionsWithTasks,
    companiesMap,
    servicesMap,
    tiersMap,
    payrollTasksMap,
    metrics,
    loading,
    isRefreshing,
    loadError,
    refreshWorkspace,
    openSubmitDrawer,
    openDetailsDrawer,
  } = useWorkspace();

  const toast = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [previewFile, setPreviewFile] = useState<{
    url: string;
    name: string;
  } | null>(null);

  const deliverableTypeOptions = useMemo(
    () => [
      { key: "ALL", label: "All Types" },
      ...getDynamicDeliverableTypeOptions(
        submissionsWithTasks.map((s) => s.deliverableType)
      ).map((opt) => ({ key: opt.value, label: opt.label })),
    ],
    [submissionsWithTasks]
  );

  const statusFilterOptions = useMemo(
    () => [
      { key: "ALL", label: "All Statuses" },
      ...getDynamicTaskStatusOptions(
        submissionsWithTasks.map((s) =>
          s.isLatestForTask
            ? s.parentTask?.status || s.status
            : s.adminFeedback
            ? "REVISION"
            : s.status
        )
      )
        .filter((opt) => opt.value !== "PENDING")
        .map((opt) => ({
          key: opt.value,
          label: getTaskStatusMeta(opt.value).submissionLabel,
        })),
    ],
    [submissionsWithTasks]
  );

  const filteredSubmissions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return submissionsWithTasks.filter((sub) => {
      if (!sub) return false;
      const parent = sub.parentTask;
      const info = parent
        ? resolveTaskDetails(
            parent,
            companiesMap,
            servicesMap,
            tiersMap,
            undefined,
            payrollTasksMap,
            sub
          )
        : null;
      const media = getSubmissionMedia(sub, info?.assetProfile);

      const effectiveStatus = safeString(
        sub.isLatestForTask
          ? parent?.status || sub.status
          : sub.adminFeedback
          ? "REVISION"
          : sub.status,
        "SUBMITTED"
      ).toUpperCase();

      const matchesSearch =
        !q ||
        safeString(parent?.title).toLowerCase().includes(q) ||
        safeString(info?.companyName).toLowerCase().includes(q) ||
        safeString(info?.serviceName).toLowerCase().includes(q) ||
        safeString(info?.tierName).toLowerCase().includes(q) ||
        safeString(sub.notes).toLowerCase().includes(q) ||
        safeString(sub.adminFeedback).toLowerCase().includes(q) ||
        safeString(media.label).toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === "ALL" || effectiveStatus === statusFilter;

      const resolvedType = sub.deliverableType
        ? safeString(sub.deliverableType).toUpperCase()
        : media.isVideo
        ? "VIDEO_LINK"
        : media.isFile
        ? "DOCUMENT_FILE"
        : "";
      const matchesType =
        typeFilter === "ALL" || resolvedType === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [
    submissionsWithTasks,
    searchTerm,
    statusFilter,
    typeFilter,
    companiesMap,
    servicesMap,
    tiersMap,
  ]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
              Deliverables &amp; Revision Loop
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            My Submissions
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Review every versioned video link or document you have submitted, read reviewer notes, and submit revisions when requested.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void refreshWorkspace(true)}
            disabled={isRefreshing}
            className="min-h-[44px] p-3 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            title="Refresh submissions"
          >
            <RefreshCw
              className={`w-4 h-4 ${
                isRefreshing ? "animate-spin text-brand-accent" : ""
              }`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => openSubmitDrawer({ focusForm: true })}
            className="min-h-[44px] px-5 py-3 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md hover:shadow-lg transition-all duration-300 flex items-center gap-2 cursor-pointer hover:-translate-y-0.5"
          >
            <Send className="w-4 h-4" />
            <span>Submit Deliverable</span>
          </button>
        </div>
      </div>

      {/* Non-blocking Error Banner */}
      {loadError && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span className="font-medium">{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshWorkspace(false)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Total Versions
            </span>
            <div className="text-2xl font-extrabold text-text-primary tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={submissionsWithTasks.length} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Submitted deliverables
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-accent flex items-center justify-center">
            <ClipboardCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Awaiting Review
            </span>
            <div className="text-2xl font-extrabold text-blue-500 tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={metrics.awaitingReviewCount} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Pending admin sign-off
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Revision Cycle
            </span>
            <div className="text-2xl font-extrabold text-amber-500 tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={metrics.revisionNeededCount} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Updates requested
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <RotateCcw className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-5 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Approved
            </span>
            <div className="text-2xl font-extrabold text-emerald-500 tracking-tight mt-1">
              {loading ? (
                <div className="h-7 w-12 bg-border-subtle animate-pulse rounded" />
              ) : (
                <AnimatedCounter value={metrics.approvedCount} />
              )}
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Greenlit deliverables
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative flex-1 lg:max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search submissions by task, client, notes, or feedback..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs sm:text-sm text-text-primary outline-none bg-bg-app transition-all placeholder:text-gray-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-bg-app border border-border-subtle text-xs self-start lg:self-auto">
            {deliverableTypeOptions.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTypeFilter(item.key)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  typeFilter === item.key
                    ? "bg-bg-surface text-brand-accent shadow-sm"
                    : "text-gray-400 hover:text-text-primary"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {statusFilterOptions.map((pill) => {
            const active = statusFilter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setStatusFilter(pill.key)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  active
                    ? "bg-brand-primary text-white border-brand-accent shadow-sm"
                    : "bg-bg-app text-gray-500 dark:text-gray-300 border-border-subtle hover:border-brand-accent/40 hover:text-text-primary"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Submissions Table (Desktop) & Stacked Cards (Mobile/Tablet) */}
      <div className="bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden transition-colors">
        {/* Desktop Data Table */}
        <div className="hidden lg:block w-full max-w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-bg-surface z-10 border-b border-border-subtle">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="py-3.5 px-3.5 xl:px-5">Task &amp; Client</th>
                <th className="py-3.5 px-3.5 xl:px-5">Deliverable Media</th>
                <th className="py-3.5 px-3.5 xl:px-5">Submitted</th>
                <th className="py-3.5 px-3.5 xl:px-5">Locked Rate</th>
                <th className="py-3.5 px-3.5 xl:px-5">Admin Revision Notes</th>
                <th className="py-3.5 px-3.5 xl:px-5">Status</th>
                <th className="py-3.5 px-3.5 xl:px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-gray-400">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-brand-accent" />
                      <span>Loading your submissions history...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredSubmissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-gray-400">
                    <div className="max-w-sm mx-auto space-y-2">
                      <ClipboardCheck className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
                      <p className="text-sm font-semibold text-text-primary">
                        No submissions found
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {searchTerm ||
                        statusFilter !== "ALL" ||
                        typeFilter !== "ALL"
                          ? "Try adjusting your search or filter selections."
                          : "Submit a deliverable link or file for an assigned task to track its review status here."}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredSubmissions.map((sub) => {
                  const parent = sub.parentTask;
                  const info = parent
                    ? resolveTaskDetails(
                        parent,
                        companiesMap,
                        servicesMap,
                        tiersMap,
                        undefined,
                        payrollTasksMap,
                        sub
                      )
                    : null;
                  const media = getSubmissionMedia(sub, info?.assetProfile);
                  const isRevisionTask =
                    parent?.status === "REVISION" && sub.isLatestForTask;
                  const effectiveStatus = sub.isLatestForTask
                    ? parent?.status || sub.status || "SUBMITTED"
                    : sub.adminFeedback
                    ? "REVISION"
                    : sub.status || "SUBMITTED";
                  const statusMeta = getTaskStatusMeta(effectiveStatus);

                  return (
                    <tr
                      key={sub.id}
                      onClick={() =>
                        openDetailsDrawer({
                          task: parent || null,
                          taskId: parent?.id || sub.taskId,
                          submission: sub,
                        })
                      }
                      className="hover:bg-border-subtle/25 transition-colors group cursor-pointer"
                    >
                      <td className="py-3 px-3.5 xl:px-5">
                        <div className="min-w-0 max-w-xs space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-bg-app border border-border-subtle font-mono text-[10px] font-bold text-gray-500 shrink-0">
                              v{sub.version ?? 1}
                            </span>
                            <p className="font-bold text-text-primary group-hover:text-brand-accent transition-colors truncate text-sm">
                              {safeString(parent?.title, "—")}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-400">
                            <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                              <Building2 className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {info?.companyName || "—"}
                              </span>
                            </span>
                            {info?.serviceName && info.serviceName !== "—" && (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${info.assetProfile.badgeClass}`}
                              >
                                {info.serviceName}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        {media.href ? (
                          media.isFile ? (
                            <div
                              className="inline-flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewFile({
                                    url: media.href!,
                                    name: media.originalName,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold text-xs bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600/25 transition-colors cursor-pointer"
                                title={media.originalName}
                              >
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span className="max-w-[130px] truncate">
                                  {media.originalName}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                                  Open PDF
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void downloadDeliverableFile(
                                    media.href!,
                                    media.downloadName || "deliverable.pdf"
                                  ).catch((err: unknown) =>
                                    toast.error(
                                      err instanceof Error
                                        ? err.message
                                        : "Unable to download file."
                                    )
                                  )
                                }
                                className="p-1.5 rounded-lg bg-bg-app border border-border-subtle text-gray-500 hover:text-brand-accent hover:border-brand-accent/50 transition-colors cursor-pointer"
                                title="Download file"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <a
                              href={media.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-semibold text-xs transition-colors bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20"
                            >
                              <Video className="w-3.5 h-3.5 shrink-0" />
                              <span className="max-w-[170px] truncate">
                                Open Video Link
                              </span>
                              <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                            </a>
                          )
                        ) : (
                          <span className="text-gray-400 italic">
                            Notes only
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap text-gray-500 dark:text-gray-400 font-mono text-[11px]">
                        {safeDateTime(sub.createdAt)}
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs">
                          <Banknote className="w-3.5 h-3.5" />
                          <span>{formatEtb(info?.rateEtb ?? 0)}</span>
                        </span>
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 max-w-xs">
                        {sub.adminFeedback ? (
                          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 rounded-lg line-clamp-2">
                            {sub.adminFeedback}
                          </p>
                        ) : sub.notes ? (
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            {sub.notes}
                          </p>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 xl:px-5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${statusMeta.pillClass}`}
                        >
                          {statusMeta.submissionLabel}
                        </span>
                      </td>

                      <td
                        className="py-3 px-3.5 xl:px-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-2">
                          {isRevisionTask && parent && (
                            <button
                              type="button"
                              onClick={() =>
                                openSubmitDrawer({ task: parent, focusForm: true })
                              }
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Submit Revision</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              openDetailsDrawer({
                                task: parent || null,
                                taskId: parent?.id || sub.taskId,
                                submission: sub,
                              })
                            }
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-xs font-semibold text-text-primary hover:text-brand-accent transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Card View */}
        <div className="lg:hidden divide-y divide-border-subtle">
          {loading ? (
            <div className="p-8 text-center text-gray-400">
              <RefreshCw className="w-5 h-5 animate-spin text-brand-accent mx-auto mb-2" />
              <p className="text-xs">Loading submissions...</p>
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="p-8 text-center text-gray-400 space-y-2">
              <ClipboardCheck className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600" />
              <p className="text-xs font-semibold text-text-primary">
                No submissions found
              </p>
            </div>
          ) : (
            filteredSubmissions.map((sub) => {
              const parent = sub.parentTask;
              const info = parent
                ? resolveTaskDetails(
                    parent,
                    companiesMap,
                    servicesMap,
                    tiersMap,
                    undefined,
                    payrollTasksMap,
                    sub
                  )
                : null;
              const media = getSubmissionMedia(sub, info?.assetProfile);
              const isRevisionTask =
                parent?.status === "REVISION" && sub.isLatestForTask;
              const effectiveStatus = sub.isLatestForTask
                ? parent?.status || sub.status || "SUBMITTED"
                : sub.adminFeedback
                ? "REVISION"
                : sub.status || "SUBMITTED";
              const statusMeta = getTaskStatusMeta(effectiveStatus);

              return (
                <div
                  key={sub.id}
                  onClick={() =>
                    openDetailsDrawer({
                      task: parent || null,
                      taskId: parent?.id || sub.taskId,
                      submission: sub,
                    })
                  }
                  className="p-4 sm:p-5 space-y-3 cursor-pointer hover:bg-border-subtle/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono font-bold text-gray-400">
                          v{sub.version ?? 1}
                        </span>
                        <span className="text-[11px] font-bold text-brand-primary dark:text-brand-accent truncate max-w-[160px]">
                          {info?.companyName || "—"}
                        </span>
                        {info?.serviceName && info.serviceName !== "—" && (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${info.assetProfile.badgeClass}`}
                          >
                            {info.serviceName}
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-text-primary text-sm sm:text-base truncate mt-0.5">
                        {safeString(parent?.title, "—")}
                      </h3>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <span className="font-mono font-bold text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                        <Banknote className="w-3 h-3" />
                        <span>{formatEtb(info?.rateEtb ?? 0)}</span>
                      </span>
                      <div>
                        <span
                          className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full ${statusMeta.pillClass}`}
                        >
                          {statusMeta.submissionLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  {media.href && (
                    media.isFile ? (
                      <div
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-bg-app border border-border-subtle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="text-xs font-semibold text-text-primary truncate">
                            {media.originalName}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFile({
                                url: media.href!,
                                name: media.originalName,
                              })
                            }
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                          >
                            Open PDF
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadDeliverableFile(
                                media.href!,
                                media.downloadName || "deliverable.pdf"
                              ).catch((err: unknown) =>
                                toast.error(
                                  err instanceof Error
                                    ? err.message
                                    : "Unable to download file."
                                )
                              )
                            }
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-border-subtle bg-bg-surface text-text-primary hover:text-brand-accent flex items-center justify-center cursor-pointer"
                            title="Download"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <a
                        href={media.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="min-h-[44px] flex items-center justify-between gap-2 p-2.5 rounded-xl bg-bg-app border border-border-subtle text-xs font-mono text-blue-500 hover:underline"
                      >
                        <span className="truncate">
                          Open Video Link: {media.href}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    )
                  )}

                  {sub.adminFeedback && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-xs">
                      <span className="font-bold">Admin Feedback: </span>
                      {sub.adminFeedback}
                    </div>
                  )}

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle/50"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[10px] font-mono text-gray-400">
                      {safeDateTime(sub.createdAt)}
                    </span>

                    <div className="flex items-center gap-2">
                      {isRevisionTask && parent && (
                        <button
                          type="button"
                          onClick={() =>
                            openSubmitDrawer({ task: parent, focusForm: true })
                          }
                          className="min-h-[40px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Submit Revision</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          openDetailsDrawer({
                            task: parent || null,
                            taskId: parent?.id || sub.taskId,
                            submission: sub,
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-xs font-semibold text-text-primary hover:text-brand-accent flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <PdfPreviewModal
        isOpen={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        fileUrl={previewFile?.url || null}
        originalName={previewFile?.name}
      />
    </div>
  );
}

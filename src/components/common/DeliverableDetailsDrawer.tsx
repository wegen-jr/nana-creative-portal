"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileImage,
  FileSpreadsheet,
  FileText,
  Layers,
  Link as LinkIcon,
  Loader2,
  Mail,
  Phone,
  RotateCcw,
  Send,
  Tag,
  User,
  Video,
  Wallet,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import { useToast } from "@/contexts/ToastContext";
import {
  Company,
  ServiceDepartment,
  ServiceTier,
  Task,
  TaskSubmission,
  UserResponseDto,
} from "@/types/api.types";
import taskService from "@/services/taskService";
import taskSubmissionService from "@/services/taskSubmissionService";
import {
  formatEtb,
  isImageUrl,
  pickMonetaryAmount,
  safeDate,
  safeDateTime,
  safeString,
} from "@/utils/apiHelpers";
import {
  detectMediaKind,
  getSubmissionMedia,
  getTaskStatusMeta,
  isCleanDisplayName,
  resolveTaskDetails,
  resolveTierRateEtb,
  sanitizeHttpUrl,
  sortSubmissionsNewestFirst,
} from "@/utils/workspaceHelpers";
import { HydratedPayrollTaskItem } from "@/utils/payrollHydration";

export interface DeliverableDetailsContext {
  task?: Task | null;
  taskId?: string;
  submission?: TaskSubmission | null;
  payrollItem?: HydratedPayrollTaskItem | null;
  cycleLabel?: string;
  isPaidCycle?: boolean;
}

async function hydrateSubmissionList(
  taskId: string,
  list: TaskSubmission[]
): Promise<TaskSubmission[]> {
  const hydrated = await Promise.all(
    list.map(async (sub) => {
      const media = getSubmissionMedia(sub);
      if (!media.href && sub.id) {
        try {
          const fullSub = await taskSubmissionService.getSubmissionById(
            taskId,
            sub.id
          );
          if (fullSub) return { ...sub, ...fullSub };
        } catch {
          // Keep summary item if detail fetch fails
        }
      }
      return sub;
    })
  );
  return sortSubmissionsNewestFirst(hydrated);
}

interface DeliverableDetailsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  context: DeliverableDetailsContext | null;
  companiesMap?: Record<string, Company>;
  servicesMap?: Record<string, ServiceDepartment>;
  tiersMap?: Record<string, ServiceTier>;
  usersMap?: Record<string, UserResponseDto>;
  currentUser?: UserResponseDto | null;
  primaryActionLabel?: string;
  onPrimaryAction?: (task: Task) => void;
  enableAdminReview?: boolean;
  onReviewSuccess?: () => void;
}

export default function DeliverableDetailsDrawer({
  isOpen,
  onClose,
  context,
  companiesMap = {},
  servicesMap = {},
  tiersMap = {},
  usersMap = {},
  currentUser = null,
  primaryActionLabel,
  onPrimaryAction,
  enableAdminReview = false,
  onReviewSuccess,
}: DeliverableDetailsDrawerProps) {
  const toast = useToast();
  const [liveTask, setLiveTask] = useState<Task | null>(null);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>("");
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Admin inline review state (Approve & Request Revision)
  const [showRevisionForm, setShowRevisionForm] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState("");
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [isApproving, setIsApproving] = useState(false);

  const targetTaskId =
    context?.task?.id ||
    context?.taskId ||
    context?.payrollItem?.taskId ||
    context?.submission?.taskId ||
    "";

  const initialSubmissionId = context?.submission?.id || "";

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;

    void Promise.resolve().then(async () => {
      if (cancelled) return;
      setLiveTask(context?.task || context?.payrollItem?.parentTask || null);
      setSubmissions(context?.submission ? [context.submission] : []);
      setSelectedSubmissionId(initialSubmissionId);
      setShowRevisionForm(false);
      setAdminFeedback("");
      setShowApproveConfirm(false);

      if (!targetTaskId) {
        setLoadingDetail(false);
        return;
      }

      setLoadingDetail(true);
      const [taskRes, subsRes] = await Promise.allSettled([
        taskService.getTaskById(targetTaskId),
        taskSubmissionService.getSubmissionsByTaskId(targetTaskId),
      ]);

      if (cancelled) return;

      if (taskRes.status === "fulfilled" && taskRes.value) {
        setLiveTask(taskRes.value);
      }

      if (subsRes.status === "fulfilled" && Array.isArray(subsRes.value)) {
        const sorted = await hydrateSubmissionList(targetTaskId, subsRes.value);
        if (cancelled) return;
        setSubmissions(sorted);
        if (
          initialSubmissionId &&
          sorted.some((s) => s.id === initialSubmissionId)
        ) {
          setSelectedSubmissionId(initialSubmissionId);
        } else if (sorted.length > 0) {
          setSelectedSubmissionId(sorted[0].id);
        }
      }

      setLoadingDetail(false);
    });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    targetTaskId,
    initialSubmissionId,
    context?.task,
    context?.payrollItem,
    context?.submission,
  ]);

  const mergedTask: Task | null = useMemo(() => {
    const base =
      liveTask ||
      context?.task ||
      context?.payrollItem?.parentTask ||
      null;
    if (base) return base;
    if (!context?.payrollItem) return null;
    const p = context.payrollItem;
    return {
      id: p.taskId,
      companyId: p.companyId || "",
      serviceId: p.serviceId || "",
      tierId: p.tierId || "",
      assignedToId: p.staffId || "",
      title: p.title,
      postingDate: p.postingDate || "",
      postingTime: p.postingTime || "",
      rawAssetsUrl: p.rawAssetsUrl,
      brief: p.brief,
      isUrgent: p.isUrgent,
      status: (p.status as Task["status"]) || "APPROVED",
      approvedAt: p.approvedAt,
      rateLockedEtb: p.rateEtb,
      rateLockedUsd: p.rateEtb,
      createdAt: p.approvedAt || "",
      updatedAt: p.approvedAt || "",
    };
  }, [liveTask, context]);

  const activeSubmission: TaskSubmission | null = useMemo(() => {
    if (submissions.length === 0) return context?.submission || null;
    if (selectedSubmissionId) {
      return (
        submissions.find((s) => s.id === selectedSubmissionId) || submissions[0]
      );
    }
    return submissions[0];
  }, [submissions, selectedSubmissionId, context?.submission]);

  const resolved = useMemo(() => {
    if (!mergedTask) return null;
    const payrollTasksMap =
      context?.payrollItem && mergedTask.id
        ? {
            [mergedTask.id]: context.payrollItem as unknown as Record<
              string,
              unknown
            >,
          }
        : undefined;
    return resolveTaskDetails(
      mergedTask,
      companiesMap,
      servicesMap,
      tiersMap,
      usersMap,
      payrollTasksMap,
      activeSubmission
    );
  }, [
    mergedTask,
    companiesMap,
    servicesMap,
    tiersMap,
    usersMap,
    context?.payrollItem,
    activeSubmission,
  ]);

  if (!context || !mergedTask || !resolved) {
    return (
      <SlidingDrawer
        isOpen={isOpen}
        onClose={onClose}
        title="Deliverable Details"
        subtitle="Inspect task specifications, deliverables, and ETB payout."
        widthClass="sm:max-w-xl lg:w-[46vw] lg:max-w-3xl"
      >
        <div className="py-12 text-center text-xs text-gray-400">
          Select a deliverable row to inspect its details.
        </div>
      </SlidingDrawer>
    );
  }

  const payrollItem = context.payrollItem;
  const companyName =
    resolved.companyName !== "—"
      ? resolved.companyName
      : isCleanDisplayName(payrollItem?.companyName)
      ? payrollItem!.companyName
      : "—";
  const serviceName =
    resolved.serviceName !== "—"
      ? resolved.serviceName
      : isCleanDisplayName(payrollItem?.serviceName)
      ? payrollItem!.serviceName
      : resolved.assetProfile.departmentName;
  const tierName =
    resolved.tierName !== "—"
      ? resolved.tierName
      : isCleanDisplayName(payrollItem?.tierName)
      ? payrollItem!.tierName
      : "—";

  // Resolve creator / submitter name & email from all available live sources
  const submitterUser =
    activeSubmission?.submittedBy ||
    activeSubmission?.user ||
    (activeSubmission?.userId ? usersMap[activeSubmission.userId] : undefined);
  const assignedUser =
    resolved.assignee ||
    (payrollItem?.staffId ? usersMap[payrollItem.staffId] : undefined) ||
    (currentUser &&
    (mergedTask.assignedToId === currentUser.id ||
      payrollItem?.staffId === currentUser.id)
      ? currentUser
      : undefined);

  const creatorName = isCleanDisplayName(submitterUser?.name)
    ? submitterUser!.name.trim()
    : resolved.assigneeName !== "—"
    ? resolved.assigneeName
    : isCleanDisplayName(payrollItem?.staffName)
    ? payrollItem!.staffName
    : isCleanDisplayName(assignedUser?.name)
    ? assignedUser!.name.trim()
    : safeString(
        submitterUser?.email ||
          resolved.assigneeEmail ||
          payrollItem?.staffEmail ||
          assignedUser?.email
      ).trim() || "—";

  const creatorEmail =
    safeString(submitterUser?.email).trim() ||
    resolved.assigneeEmail ||
    safeString(payrollItem?.staffEmail).trim() ||
    safeString(assignedUser?.email).trim();

  // Payout breakdown in pure ETB
  const tierRateEtb = resolveTierRateEtb(resolved.tier);
  const lockedTaskRateEtb = resolved.rateEtb;
  const payrollRateEtb = payrollItem?.rateEtb ?? 0;
  const effectivePayoutEtb = pickMonetaryAmount(
    payrollRateEtb,
    lockedTaskRateEtb,
    tierRateEtb
  );

  const statusMeta = getTaskStatusMeta(mergedTask.status);
  const rawAssetsHref = sanitizeHttpUrl(
    mergedTask.rawAssetsUrl || payrollItem?.rawAssetsUrl
  );
  const media = activeSubmission
    ? getSubmissionMedia(activeSubmission, resolved.assetProfile)
    : null;
  const previewIsImage = Boolean(media?.href && isImageUrl(media.href));

  const renderAssetIcon = (urlOrName?: string | null) => {
    const kind = detectMediaKind(urlOrName);
    switch (kind) {
      case "video":
        return <Video className="w-5 h-5 text-blue-500 shrink-0" />;
      case "image":
        return <FileImage className="w-5 h-5 text-purple-500 shrink-0" />;
      case "doc":
        return <FileSpreadsheet className="w-5 h-5 text-emerald-500 shrink-0" />;
      default:
        return <FileText className="w-5 h-5 text-brand-accent shrink-0" />;
    }
  };

  const handleApprove = async () => {
    if (!activeSubmission) {
      toast.error("No submission found to approve yet.");
      setShowApproveConfirm(false);
      return;
    }
    setIsApproving(true);
    try {
      await taskSubmissionService.approveSubmission(
        mergedTask.id,
        activeSubmission.id
      );
      toast.success(
        `Task "${mergedTask.title}" approved and synced to 10th-of-month payroll`
      );
      setShowApproveConfirm(false);
      onReviewSuccess?.();
      onClose();
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsApproving(false);
    }
  };

  const handleRejectWithFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubmission) {
      toast.error("No submission found to request revisions on.");
      return;
    }
    if (!adminFeedback.trim()) {
      toast.error("Please provide revision feedback for the creator.");
      return;
    }
    setIsSubmittingFeedback(true);
    try {
      await taskSubmissionService.rejectSubmission(
        mergedTask.id,
        activeSubmission.id,
        {
          adminFeedback: adminFeedback.trim(),
        }
      );
      toast.success("Revision requested. Task status updated to Revision.");
      setShowRevisionForm(false);
      setAdminFeedback("");
      const [taskRes, subsRes] = await Promise.allSettled([
        taskService.getTaskById(mergedTask.id),
        taskSubmissionService.getSubmissionsByTaskId(mergedTask.id),
      ]);
      if (taskRes.status === "fulfilled" && taskRes.value) {
        setLiveTask(taskRes.value);
      }
      if (subsRes.status === "fulfilled" && Array.isArray(subsRes.value)) {
        const sorted = await hydrateSubmissionList(mergedTask.id, subsRes.value);
        setSubmissions(sorted);
      }
      onReviewSuccess?.();
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  return (
    <SlidingDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={safeString(mergedTask.title, "Deliverable Details")}
      subtitle={`${companyName} • ${serviceName}`}
      widthClass="sm:max-w-xl lg:w-[48vw] lg:max-w-3xl"
    >
      <div className="space-y-6">
        {loadingDetail && (
          <div className="p-3 rounded-xl bg-bg-app border border-border-subtle flex items-center gap-2 text-xs text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin text-brand-accent shrink-0" />
            <span>Syncing live task, submission versions, and payout details...</span>
          </div>
        )}

        {/* Top Status, Service Department Badge & Total ETB Payout Ribbon */}
        <div className="p-4 rounded-2xl bg-bg-app border border-border-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${statusMeta.pillClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
              <span>{statusMeta.label}</span>
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${resolved.assetProfile.badgeClass}`}
            >
              <Layers className="w-3 h-3 shrink-0" />
              <span>{serviceName}</span>
            </span>

            {mergedTask.isUrgent && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-500/10 text-red-500 border border-red-500/25">
                <AlertTriangle className="w-3 h-3" />
                <span>URGENT</span>
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono font-extrabold text-sm">
            <Banknote className="w-4 h-4 shrink-0" />
            <span>{formatEtb(effectivePayoutEtb)}</span>
          </div>
        </div>

        {/* Core Context Cards: Client, Creator, Service & Tier */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          {/* Linked Client Company */}
          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Linked Client Company
            </span>
            <p className="font-bold text-text-primary text-sm flex items-center gap-1.5 truncate">
              <Building2 className="w-4 h-4 text-brand-accent shrink-0" />
              <span className="truncate">{companyName}</span>
            </p>
            {(resolved.company?.managerName || resolved.company?.managerPhone) && (
              <p className="text-[11px] text-gray-500 dark:text-gray-400 flex flex-wrap items-center gap-2 pt-0.5">
                {resolved.company?.managerName && (
                  <span>Mgr: {resolved.company.managerName}</span>
                )}
                {resolved.company?.managerPhone && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="w-3 h-3" />
                    {resolved.company.managerPhone}
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Assigned Creator / Submitter */}
          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Assigned Creator / Submitter
            </span>
            <p className="font-bold text-text-primary text-sm flex items-center gap-1.5 truncate">
              <User className="w-4 h-4 text-brand-accent shrink-0" />
              <span className="truncate">{creatorName}</span>
            </p>
            {creatorEmail && (
              <p className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1.5 truncate font-mono">
                <Mail className="w-3 h-3 shrink-0" />
                <span className="truncate">{creatorEmail}</span>
              </p>
            )}
          </div>

          {/* Service Department & Pricing Tier */}
          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Service Department &amp; Pricing Tier
            </span>
            <p className="font-bold text-text-primary flex items-center gap-1.5 truncate">
              <Tag className="w-3.5 h-3.5 text-brand-accent shrink-0" />
              <span className="truncate">
                {serviceName}
                {tierName !== "—" ? ` • ${tierName}` : ""}
              </span>
            </p>
            {(resolved.assetProfile.departmentCategory ||
              resolved.assetProfile.departmentCode) && (
              <p className="text-[11px] font-mono text-gray-400 truncate">
                {[
                  resolved.assetProfile.departmentCategory,
                  resolved.assetProfile.departmentCode
                    ? `Code: ${resolved.assetProfile.departmentCode}`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </p>
            )}
            {resolved.assetProfile.departmentDescription && (
              <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-2 pt-0.5">
                {resolved.assetProfile.departmentDescription}
              </p>
            )}
          </div>

          {/* Timeline & Approval Timestamps */}
          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Schedule &amp; Timestamps
            </span>
            <p className="font-mono font-semibold text-text-primary flex items-center gap-1.5 truncate">
              <Calendar className="w-3.5 h-3.5 text-brand-accent shrink-0" />
              <span className="truncate">
                Post: {resolved.postingDisplay}
              </span>
            </p>
            <p className="text-[11px] font-mono text-gray-400 flex items-center gap-1.5 truncate">
              <Clock className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {mergedTask.approvedAt
                  ? `Approved: ${safeDateTime(mergedTask.approvedAt)}`
                  : activeSubmission?.createdAt
                  ? `Submitted: ${safeDateTime(activeSubmission.createdAt)}`
                  : `Due: ${resolved.deadlineDisplay}`}
              </span>
            </p>
          </div>
        </div>

        {/* Metadata Tags */}
        {resolved.metadataEntries.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {resolved.metadataEntries.map((item) => (
              <span
                key={`${item.label}-${item.value}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-app border border-border-subtle text-xs"
              >
                <span className="text-gray-400 font-medium">{item.label}:</span>
                <span className="font-bold text-text-primary">{item.value}</span>
              </span>
            ))}
          </div>
        )}

        {/* Description / Creative Brief */}
        <div className="p-4 rounded-2xl bg-bg-app border border-border-subtle space-y-1.5">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            Task Description &amp; Brief
          </span>
          <p className="text-xs sm:text-sm text-text-primary leading-relaxed whitespace-pre-wrap">
            {safeString(mergedTask.brief).trim() ||
              "No additional creative brief provided."}
          </p>
        </div>

        {/* Service-Aware Source Assets Link */}
        {rawAssetsHref && (
          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <LinkIcon className="w-4 h-4 text-brand-accent shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                  {resolved.assetProfile.sourceAssetLabel}
                </span>
                <p className="text-xs font-mono text-text-primary truncate">
                  {rawAssetsHref}
                </p>
              </div>
            </div>
            <a
              href={rawAssetsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <span>{resolved.assetProfile.sourceAssetActionLabel}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Deliverable Asset / Link / File Preview & Submission Notes */}
        <div className="p-4 sm:p-5 rounded-2xl bg-bg-app border border-border-subtle space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                Deliverable Asset &amp; Submission Notes
              </span>
              <h3 className="text-sm font-bold text-text-primary mt-0.5">
                {activeSubmission
                  ? `${resolved.assetProfile.departmentName} Deliverable (v${
                      activeSubmission.version ?? 1
                    })`
                  : "Submission Status"}
              </h3>
            </div>

            {submissions.length > 1 && (
              <div className="flex items-center gap-1 flex-wrap">
                {submissions.map((sub, idx) => {
                  const isActive = activeSubmission?.id === sub.id;
                  const versionNum = sub.version ?? submissions.length - idx;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSelectedSubmissionId(sub.id)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                        isActive
                          ? "bg-brand-primary text-brand-accent"
                          : "bg-bg-surface border border-border-subtle text-gray-500 hover:text-text-primary"
                      }`}
                    >
                      v{versionNum}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {!activeSubmission ? (
            <div className="p-4 rounded-xl bg-bg-surface border border-border-subtle text-xs text-gray-500 dark:text-gray-400">
              No deliverable link or file submission has been uploaded for this task yet.
            </div>
          ) : (
            <div className="space-y-3">
              {media?.href ? (
                <div className="rounded-xl bg-bg-surface border border-border-subtle overflow-hidden">
                  {previewIsImage && (
                    <div className="border-b border-border-subtle bg-black/5 dark:bg-black/20 p-3 flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={media.href}
                        alt={media.label}
                        className="max-h-56 w-auto rounded-lg object-contain"
                      />
                    </div>
                  )}

                  <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-center shrink-0 mt-0.5">
                        {renderAssetIcon(
                          activeSubmission.originalName || media.href
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${resolved.assetProfile.badgeClass}`}
                          >
                            {media.isVideo
                              ? resolved.assetProfile.deliverableLinkBadge
                              : resolved.assetProfile.deliverableFileBadge}
                          </span>
                          <p className="text-xs font-bold text-text-primary truncate">
                            {media.isFile ? media.originalName : media.label}
                          </p>
                        </div>
                        <a
                          href={media.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-mono text-brand-primary dark:text-brand-accent underline break-all hover:opacity-80 inline-flex items-start gap-1"
                          title={media.href}
                        >
                          <span className="break-all">{media.href}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
                        </a>
                      </div>
                    </div>

                    <a
                      href={media.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <span>
                        {media.isFile ? "Open Document" : "Open Video Link"}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-bg-surface border border-border-subtle text-xs text-gray-500 flex items-center justify-between gap-2">
                  <span className="font-medium text-text-primary">
                    {media?.isFile && media.originalName
                      ? media.originalName
                      : "Notes only"}
                  </span>
                  {media?.isFile && (
                    <span className="text-[11px] text-amber-600 dark:text-amber-400">
                      No direct storage URL saved on this legacy record
                    </span>
                  )}
                </div>
              )}

              {/* Submission Notes */}
              <div className="p-3.5 rounded-xl bg-bg-surface border border-border-subtle space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                  {resolved.assetProfile.notesLabel}
                </span>
                <p className="text-xs text-text-primary leading-relaxed whitespace-pre-wrap">
                  {safeString(activeSubmission.notes).trim() ||
                    "No submission notes included."}
                </p>
              </div>

              {/* Submission Timestamps */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-mono text-gray-400 px-1">
                <span>
                  Submitted: {safeDateTime(activeSubmission.createdAt)}
                </span>
                {mergedTask.approvedAt && (
                  <span>Approved: {safeDateTime(mergedTask.approvedAt)}</span>
                )}
                {mergedTask.createdAt && (
                  <span>Task Created: {safeDate(mergedTask.createdAt)}</span>
                )}
              </div>

              {/* Admin Review Notes */}
              {activeSubmission.adminFeedback && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" />
                    Admin Review Notes
                  </span>
                  <p className="text-xs text-amber-900 dark:text-amber-100 leading-relaxed whitespace-pre-wrap">
                    {activeSubmission.adminFeedback}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Exact ETB Payout Breakdown */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[#0B3B24]/5 dark:bg-[#0B3B24]/30 border border-[#8CC63F]/30 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#8CC63F]" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-text-primary">
                ETB Payout Breakdown
              </span>
            </div>
            <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
              {context.cycleLabel ||
                (context.isPaidCycle
                  ? "Paid & Archived Cycle"
                  : mergedTask.status === "APPROVED"
                  ? "10th-of-Month Cycle (Approved)"
                  : "Pending Approval")}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-bg-surface border border-border-subtle">
              <span className="text-[10px] text-gray-400 uppercase font-bold block">
                Tier Baseline Rate
              </span>
              <span className="font-mono font-bold text-text-primary mt-0.5 block">
                {formatEtb(tierRateEtb)}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-bg-surface border border-border-subtle">
              <span className="text-[10px] text-gray-400 uppercase font-bold block">
                Task Locked Rate
              </span>
              <span className="font-mono font-bold text-text-primary mt-0.5 block">
                {formatEtb(lockedTaskRateEtb || effectivePayoutEtb)}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-bg-surface border border-[#8CC63F]/40">
              <span className="text-[10px] text-gray-400 uppercase font-bold block">
                Net Payout (ETB)
              </span>
              <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 text-sm mt-0.5 block">
                {formatEtb(effectivePayoutEtb)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#8CC63F] shrink-0" />
            <span>
              All compensation rates and payroll totals are denominated directly in Ethiopian Birr (ETB).
            </span>
          </div>
        </div>

        {/* Inline Request Revision Feedback Form */}
        {enableAdminReview && showRevisionForm && activeSubmission && (
          <form
            onSubmit={handleRejectWithFeedback}
            className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
                  Request Revisions from Creator
                </p>
                <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                  Provide actionable feedback for the creator. Task will move to Revision.
                </p>
              </div>
            </div>

            <textarea
              rows={3}
              value={adminFeedback}
              onChange={(e) => setAdminFeedback(e.target.value)}
              placeholder="Write revision notes or feedback for the creator..."
              className="w-full p-3 rounded-xl border border-amber-500/40 bg-bg-surface text-xs outline-none focus:ring-1 focus:ring-amber-500 resize-none text-text-primary"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRevisionForm(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-border-subtle text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmittingFeedback}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSubmittingFeedback ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Send Revision Request</span>
              </button>
            </div>
          </form>
        )}

        {/* Footer Actions */}
        <div className="pt-4 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 text-xs font-bold transition-colors cursor-pointer"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {enableAdminReview && mergedTask.status !== "APPROVED" && (
              <>
                <button
                  type="button"
                  disabled={!activeSubmission}
                  onClick={() => setShowRevisionForm(!showRevisionForm)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Request Revision</span>
                </button>

                <button
                  type="button"
                  disabled={!activeSubmission}
                  onClick={() => setShowApproveConfirm(true)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary text-xs font-bold tracking-wide shadow-md transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve &amp; Add to Payroll</span>
                </button>
              </>
            )}

            {enableAdminReview && mergedTask.status === "APPROVED" && (
              <div className="flex items-center gap-2 text-xs font-bold text-brand-primary dark:text-brand-accent bg-[#0B3B24]/10 dark:bg-[#0B3B24]/40 px-3.5 py-2 rounded-xl min-h-[44px]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Task Approved &amp; Locked to 10th Payroll</span>
              </div>
            )}

            {!enableAdminReview && primaryActionLabel && onPrimaryAction && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPrimaryAction(mergedTask);
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary text-xs font-bold tracking-wide shadow-md transition-all cursor-pointer"
              >
                {primaryActionLabel}
              </button>
            )}
          </div>
        </div>
      </div>

      {enableAdminReview && (
        <ConfirmationModal
          isOpen={showApproveConfirm}
          onClose={() => setShowApproveConfirm(false)}
          onConfirm={handleApprove}
          title="Approve Deliverable & Authorize Payout"
          message={`Are you sure you want to approve "${mergedTask.title}"? This marks the deliverable approved and schedules a ${formatEtb(
            effectivePayoutEtb
          )} payout for ${creatorName} in the upcoming payroll cycle.`}
          warningNote="Once approved, the task rate is locked in ETB and added to the 10th-of-month cycle summary."
          confirmText="Approve & Lock Payroll"
          confirmVariant="warning"
          isLoading={isApproving}
        />
      )}
    </SlidingDrawer>
  );
}

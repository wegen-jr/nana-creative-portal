"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Loader2,
  CheckCircle2,
  RotateCcw,
  UploadCloud,
  Link as LinkIcon,
  ExternalLink,
  Calendar,
  Banknote,
  User,
  Building2,
  FileText,
  AlertCircle,
  Clock,
  Send,
  Video,
  Layers,
  Mail,
  Download,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import {
  ServiceDepartment,
  Task,
  TaskSubmission,
} from "@/types/api.types";
import taskSubmissionService from "@/services/taskSubmissionService";
import { useToast } from "@/contexts/ToastContext";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import { formatEtb, safeDateTime, safeString } from "@/utils/apiHelpers";
import { getServiceAssetProfile } from "@/utils/serviceAssetHelpers";
import PdfPreviewModal from "@/components/common/PdfPreviewModal";
import {
  downloadDeliverableFile,
  isCleanDisplayName,
  resolveSubmissionAsset,
  resolveTaskRateEtb,
} from "@/utils/workspaceHelpers";

interface TaskSubmissionDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  onSuccess: () => void;
  resolvedNames?: {
    companyName?: string;
    serviceName?: string;
    serviceCode?: string;
    service?: ServiceDepartment;
    tierName?: string;
    assigneeName?: string;
    assigneeEmail?: string;
    rateEtb?: number;
  };
}

export default function TaskSubmissionDrawer({
  isOpen,
  onClose,
  task,
  onSuccess,
  resolvedNames,
}: TaskSubmissionDrawerProps) {
  const toast = useToast();

  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  // Revision / Reject form state
  const [showRevisionForm, setShowRevisionForm] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState("");
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  // Submit Work form state (Video Link vs Document Reference)
  const [showSubmitWork, setShowSubmitWork] = useState(false);
  const [deliverableMode, setDeliverableMode] = useState<
    "VIDEO_LINK" | "DOCUMENT_FILE"
  >("VIDEO_LINK");
  const [videoUrl, setVideoUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submissionNotes, setSubmissionNotes] = useState("");
  const [isSubmittingWork, setIsSubmittingWork] = useState(false);

  // Approve confirmation modal state
  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [previewFile, setPreviewFile] = useState<{
    url: string;
    name: string;
  } | null>(null);

  const taskId = task?.id || "";

  const serviceDisplay = isCleanDisplayName(task?.service?.name)
    ? task!.service!.name
    : isCleanDisplayName(resolvedNames?.serviceName)
    ? resolvedNames!.serviceName!
    : "—";

  const assetProfile = useMemo(
    () =>
      getServiceAssetProfile(
        task?.service || resolvedNames?.service,
        serviceDisplay !== "—" ? serviceDisplay : undefined
      ),
    [task?.service, resolvedNames?.service, serviceDisplay]
  );

  const loadSubmissions = useCallback(async () => {
    if (!taskId) return;
    setLoadingSubmissions(true);
    try {
      const data = await taskSubmissionService.getSubmissionsByTaskId(taskId);
      setSubmissions(Array.isArray(data) ? data : []);
    } catch {
      setSubmissions([]);
    } finally {
      setLoadingSubmissions(false);
    }
  }, [taskId]);

  useEffect(() => {
    if (!isOpen || !taskId) return;
    let cancelled = false;

    const init = async () => {
      setShowRevisionForm(false);
      setAdminFeedback("");
      setShowSubmitWork(false);
      setDeliverableMode(assetProfile.defaultDeliverableMode);
      setVideoUrl("");
      setSelectedFile(null);
      setSubmissionNotes("");

      setLoadingSubmissions(true);
      try {
        const data = await taskSubmissionService.getSubmissionsByTaskId(taskId);
        if (!cancelled) {
          setSubmissions(Array.isArray(data) ? data : []);
        }
      } catch {
        if (!cancelled) {
          setSubmissions([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingSubmissions(false);
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
    };
  }, [isOpen, taskId, assetProfile.defaultDeliverableMode]);

  if (!task) return null;

  const companyDisplay = isCleanDisplayName(task.company?.companyName)
    ? task.company!.companyName
    : isCleanDisplayName(resolvedNames?.companyName)
    ? resolvedNames!.companyName!
    : "—";
  const tierDisplay = isCleanDisplayName(task.tier?.name)
    ? task.tier!.name
    : isCleanDisplayName(resolvedNames?.tierName)
    ? resolvedNames!.tierName!
    : "—";
  const assigneeDisplay = isCleanDisplayName(task.assignedTo?.name)
    ? task.assignedTo!.name
    : isCleanDisplayName(resolvedNames?.assigneeName)
    ? resolvedNames!.assigneeName!
    : safeString(
        task.assignedTo?.email || resolvedNames?.assigneeEmail
      ).trim() || "—";
  const assigneeEmail =
    safeString(task.assignedTo?.email).trim() ||
    safeString(resolvedNames?.assigneeEmail).trim();

  // Most recent submission is targeted for approval or revision feedback
  const latestSubmission = submissions.length > 0 ? submissions[0] : null;

  const rateDisplay =
    resolvedNames?.rateEtb && resolvedNames.rateEtb > 0
      ? resolvedNames.rateEtb
      : resolveTaskRateEtb(task, undefined, undefined, undefined, latestSubmission);

  const handleApprove = async () => {
    if (!latestSubmission) {
      toast.error("No submission found to approve yet.");
      setShowApproveConfirm(false);
      return;
    }

    setIsApproving(true);
    try {
      await taskSubmissionService.approveSubmission(task.id, latestSubmission.id);
      toast.success(
        `Task "${task.title}" approved and synced to 10th-of-month payroll`
      );
      setShowApproveConfirm(false);
      onSuccess();
      onClose();
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsApproving(false);
    }
  };

  const handleRejectWithFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!latestSubmission) {
      toast.error("No submission found to request revisions on.");
      return;
    }
    if (!adminFeedback.trim()) {
      toast.error("Please provide revision feedback for the creator.");
      return;
    }

    setIsSubmittingFeedback(true);
    try {
      await taskSubmissionService.rejectSubmission(task.id, latestSubmission.id, {
        adminFeedback: adminFeedback.trim(),
      });
      toast.success("Revision requested. Task status updated to Revision.");
      setShowRevisionForm(false);
      setAdminFeedback("");
      onSuccess();
      await loadSubmissions();
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();

    if (deliverableMode === "VIDEO_LINK") {
      if (!videoUrl.trim()) {
        toast.error(`Please provide a valid ${assetProfile.linkOptionLabel.toLowerCase()}.`);
        return;
      }
      try {
        new URL(videoUrl.trim());
      } catch {
        toast.error("Please enter a valid full URL (including https://).");
        return;
      }
    } else {
      if (!selectedFile) {
        toast.error(`Please select a ${assetProfile.fileOptionLabel.toLowerCase()} to upload.`);
        return;
      }
    }

    setIsSubmittingWork(true);
    try {
      if (deliverableMode === "VIDEO_LINK") {
        await taskSubmissionService.submitLink(task.id, {
          url: videoUrl.trim(),
          notes: submissionNotes.trim() || undefined,
        });
      } else {
        await taskSubmissionService.submitFile(task.id, {
          file: selectedFile!,
          notes: submissionNotes.trim() || undefined,
        });
      }

      toast.success("Deliverable submitted for review.");
      setShowSubmitWork(false);
      setVideoUrl("");
      setSelectedFile(null);
      setSubmissionNotes("");
      onSuccess();
      await loadSubmissions();
    } catch (err: unknown) {
      toast.handleApiError(err);
    } finally {
      setIsSubmittingWork(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "APPROVED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#0B3B24] text-[#8CC63F] shadow-sm">
            <CheckCircle2 className="w-3.5 h-3.5" />
            APPROVED (PAYROLL LOCKED)
          </span>
        );
      case "SUBMITTED":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20">
            <Clock className="w-3.5 h-3.5" />
            READY FOR REVIEW
          </span>
        );
      case "REVISION":
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
            <RotateCcw className="w-3.5 h-3.5" />
            REVISION REQUESTED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-bg-app border border-border-subtle text-gray-500">
            <Clock className="w-3.5 h-3.5" />
            IN PROGRESS
          </span>
        );
    }
  };

  return (
    <SlidingDrawer
      isOpen={isOpen}
      onClose={onClose}
      title="Task Deliverable & Submissions"
      subtitle={`Review versioned submissions, give feedback, and authorize payout for "${task.title || "Task"}".`}
      widthClass="sm:max-w-xl lg:w-[48vw] lg:max-w-3xl"
    >
      <div className="space-y-6">
        {/* Status, Department & ETB Rate Ribbon */}
        <div className="p-4 rounded-2xl bg-bg-app border border-border-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {getStatusBadge(task.status || "PENDING")}
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${assetProfile.badgeClass}`}
            >
              <Layers className="w-3 h-3" />
              <span>{assetProfile.departmentName}</span>
            </span>
            {task.isUrgent && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-500/10 text-red-500 border border-red-500/20 animate-pulse">
                URGENT
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-xl">
            <Banknote className="w-4 h-4" />
            <span>{formatEtb(rateDisplay)}</span>
          </div>
        </div>

        {/* Task Context Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
              Client Company
            </span>
            <p className="font-bold text-text-primary mt-0.5 truncate flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-brand-accent shrink-0" />
              <span className="truncate">{companyDisplay}</span>
            </p>
          </div>

          <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
              Assigned Creator
            </span>
            <p className="font-bold text-text-primary mt-0.5 truncate flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-brand-accent shrink-0" />
              <span className="truncate">{assigneeDisplay}</span>
            </p>
            {assigneeEmail && (
              <p className="text-[11px] text-gray-400 font-mono truncate flex items-center gap-1 mt-0.5">
                <Mail className="w-3 h-3 shrink-0" />
                <span className="truncate">{assigneeEmail}</span>
              </p>
            )}
          </div>

          <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
              Service &amp; Pricing Tier
            </span>
            <p className="font-bold text-text-primary mt-0.5 truncate">
              {assetProfile.departmentName}
              {tierDisplay !== "—" ? ` • ${tierDisplay}` : ""}
            </p>
            {(assetProfile.departmentCategory ||
              assetProfile.departmentDescription) && (
              <p className="text-[10px] text-gray-400 truncate mt-0.5">
                {[
                  assetProfile.departmentCategory,
                  assetProfile.departmentDescription,
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </p>
            )}
          </div>

          <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
              Posting Schedule
            </span>
            <p className="font-mono font-semibold text-text-primary mt-0.5 truncate flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span className="truncate">
                {task.postingDate || "—"} {task.postingTime || ""}
              </span>
            </p>
          </div>
        </div>

        {/* Service-Aware Source Assets URL Link */}
        {task.rawAssetsUrl && (
          <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 pr-2">
              <LinkIcon className="w-4 h-4 text-brand-accent shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-gray-400 block">
                  {assetProfile.sourceAssetLabel}
                </span>
                <p className="text-xs text-text-primary font-mono truncate">
                  {task.rawAssetsUrl}
                </p>
              </div>
            </div>
            <a
              href={task.rawAssetsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-brand-primary text-white text-xs font-bold hover:bg-brand-accent hover:text-brand-primary transition-colors flex items-center gap-1 shrink-0"
            >
              <span>{assetProfile.sourceAssetActionLabel}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Creative Brief */}
        {task.brief && (
          <div className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-1">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
              Creative Brief
            </span>
            <p className="text-xs text-text-primary leading-relaxed whitespace-pre-wrap">
              {task.brief}
            </p>
          </div>
        )}

        {/* Versioned Submissions Timeline */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-accent" />
              <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
                Versioned Submissions ({submissions.length})
              </h3>
            </div>

            {task.status !== "APPROVED" && (
              <button
                type="button"
                onClick={() => setShowSubmitWork(!showSubmitWork)}
                className="min-h-[36px] px-2 text-xs font-bold text-brand-primary dark:text-brand-accent hover:underline cursor-pointer"
              >
                {showSubmitWork
                  ? "Hide Deliverable Form"
                  : "+ Submit Deliverable"}
              </button>
            )}
          </div>

          {/* Inline Service-Adapted Deliverable Submission Form */}
          {showSubmitWork && (
            <form
              onSubmit={handleSubmitWork}
              className="p-4 rounded-2xl bg-bg-app border border-brand-accent/40 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs font-bold text-text-primary">
                  Submit {assetProfile.departmentName} Deliverable
                </p>

                <div className="flex items-center gap-1 p-1 rounded-xl bg-bg-surface border border-border-subtle text-xs">
                  <button
                    type="button"
                    onClick={() => setDeliverableMode("VIDEO_LINK")}
                    className={`min-h-[36px] px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      deliverableMode === "VIDEO_LINK"
                        ? "bg-brand-primary text-white"
                        : "text-gray-400 hover:text-text-primary"
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>{assetProfile.linkOptionLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliverableMode("DOCUMENT_FILE")}
                    className={`min-h-[36px] px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      deliverableMode === "DOCUMENT_FILE"
                        ? "bg-brand-primary text-white"
                        : "text-gray-400 hover:text-text-primary"
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{assetProfile.fileOptionLabel}</span>
                  </button>
                </div>
              </div>

              {deliverableMode === "VIDEO_LINK" ? (
                <div>
                  <label className="block text-[11px] font-bold text-gray-400 uppercase mb-1">
                    {assetProfile.linkInputLabel}
                  </label>
                  <input
                    type="url"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder={assetProfile.linkInputPlaceholder}
                    className="w-full h-11 px-3 rounded-xl border border-border-subtle text-xs font-mono text-text-primary outline-none bg-bg-surface focus:border-brand-accent"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-gray-400 uppercase mb-1">
                    {assetProfile.fileInputLabel}
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.zip,.csv,.xlsx,.pptx,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="w-full p-2 rounded-xl border border-border-subtle text-xs text-text-primary outline-none bg-bg-surface focus:border-brand-accent file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-brand-primary file:text-white cursor-pointer"
                  />
                  {selectedFile && (
                    <p className="text-[11px] text-gray-500 mt-1 truncate">
                      Selected: <span className="font-semibold text-text-primary">{selectedFile.name}</span>
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-gray-400 uppercase mb-1">
                  {assetProfile.notesLabel}
                </label>
                <textarea
                  rows={2}
                  value={submissionNotes}
                  onChange={(e) => setSubmissionNotes(e.target.value)}
                  placeholder={assetProfile.notesPlaceholder}
                  className="w-full p-2.5 rounded-xl border border-border-subtle text-xs text-text-primary outline-none bg-bg-surface resize-none focus:border-brand-accent"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitWork(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-border-subtle text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingWork}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingWork && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Submit Deliverable</span>
                </button>
              </div>
            </form>
          )}

          {/* Submission Items */}
          {loadingSubmissions ? (
            <div className="p-8 text-center text-gray-400 flex items-center justify-center gap-2 text-xs">
              <Loader2 className="w-4 h-4 animate-spin text-brand-accent" />
              <span>Loading versioned submissions...</span>
            </div>
          ) : submissions.length === 0 ? (
            <div className="p-6 rounded-2xl bg-bg-app border border-border-subtle text-center text-gray-400 space-y-1">
              <UploadCloud className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
              <p className="text-xs font-semibold text-text-primary">
                No submissions received yet
              </p>
              <p className="text-[11px]">
                The assigned creator has not yet submitted a {assetProfile.departmentName.toLowerCase()} deliverable.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {submissions.map((sub, idx) => {
                const asset = resolveSubmissionAsset(sub, assetProfile);
                const versionLabel =
                  sub.version ?? submissions.length - idx;

                return (
                  <div
                    key={sub.id}
                    className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-text-primary">
                          Version #{versionLabel}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${assetProfile.badgeClass}`}
                        >
                          {asset.isVideo
                            ? assetProfile.deliverableLinkBadge
                            : asset.isFile
                            ? assetProfile.deliverableFileBadge
                            : "Notes only"}
                        </span>
                      </div>
                      <span className="text-[11px] text-gray-400 font-mono">
                        {safeDateTime(sub.createdAt)}
                      </span>
                    </div>

                    {asset.isVideo && asset.href ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-bg-surface border border-border-subtle">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                            <Video className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-mono truncate text-text-primary">
                            {asset.href}
                          </span>
                        </div>
                        <a
                          href={asset.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shrink-0"
                        >
                          <span>Open Video Link</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    ) : asset.isFile && asset.href ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-bg-surface border border-border-subtle">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-bold truncate text-text-primary">
                            {asset.originalName}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewFile({
                                url: asset.href!,
                                name: asset.originalName,
                              })
                            }
                            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open File (PDF)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadDeliverableFile(
                                asset.href!,
                                asset.downloadName || "deliverable.pdf"
                              ).catch((err: unknown) =>
                                toast.error(
                                  err instanceof Error
                                    ? err.message
                                    : "Unable to download file."
                                )
                              )
                            }
                            className="min-h-[38px] px-3 py-2 rounded-xl border border-border-subtle bg-bg-app hover:border-brand-accent/60 text-text-primary hover:text-brand-accent text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-lg bg-bg-surface border border-border-subtle text-xs text-gray-500">
                        Notes only
                      </div>
                    )}

                    {sub.notes && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 bg-bg-surface p-2.5 rounded-lg border border-border-subtle">
                        <span className="font-semibold text-text-primary">
                          {assetProfile.notesLabel}:{" "}
                        </span>
                        {sub.notes}
                      </p>
                    )}

                    {sub.adminFeedback && (
                      <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs">
                        <span className="font-bold">Admin Feedback: </span>
                        {sub.adminFeedback}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Inline Request Revision Feedback Form */}
        {showRevisionForm && latestSubmission && (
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
              placeholder="e.g. Please adjust the hook timing and update the caption text."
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

        {/* Footer Admin Actions */}
        <div className="pt-6 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 text-xs font-bold transition-colors cursor-pointer min-h-[44px]"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-3">
            {task.status !== "APPROVED" && (
              <>
                <button
                  type="button"
                  disabled={!latestSubmission}
                  onClick={() => setShowRevisionForm(!showRevisionForm)}
                  className="px-4 py-2.5 rounded-xl border border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed min-h-[44px] flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Request Revision</span>
                </button>

                <button
                  type="button"
                  disabled={!latestSubmission}
                  onClick={() => setShowApproveConfirm(true)}
                  className="px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary text-xs font-bold tracking-wide shadow-md transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed min-h-[44px] flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve &amp; Add to Payroll</span>
                </button>
              </>
            )}

            {task.status === "APPROVED" && (
              <div className="flex items-center gap-2 text-xs font-bold text-brand-primary dark:text-brand-accent bg-[#0B3B24]/10 dark:bg-[#0B3B24]/40 px-3.5 py-2 rounded-xl min-h-[44px]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Task Approved &amp; Locked to 10th Payroll</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Final Approval */}
      <ConfirmationModal
        isOpen={showApproveConfirm}
        onClose={() => setShowApproveConfirm(false)}
        onConfirm={handleApprove}
        title="Approve Deliverable & Authorize Payout"
        message={`Are you sure you want to approve "${task.title}"? This marks the deliverable approved and schedules a ${formatEtb(
          rateDisplay
        )} payout for ${assigneeDisplay} in the upcoming payroll cycle.`}
        warningNote="Once approved, the task rate is locked in ETB and added to the 10th-of-month cycle summary."
        confirmText="Approve & Lock Payroll"
        confirmVariant="warning"
        isLoading={isApproving}
      />
      <PdfPreviewModal
        isOpen={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        fileUrl={previewFile?.url || null}
        originalName={previewFile?.name}
      />
    </SlidingDrawer>
  );
}

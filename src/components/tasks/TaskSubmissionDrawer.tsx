"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Loader2,
  CheckCircle2,
  RotateCcw,
  UploadCloud,
  Link as LinkIcon,
  ExternalLink,
  Calendar,
  DollarSign,
  User,
  Building2,
  FileText,
  AlertCircle,
  Clock,
  Send,
  Video,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import { Task, TaskSubmission } from "@/types/api.types";
import taskSubmissionService from "@/services/taskSubmissionService";
import { useToast } from "@/contexts/ToastContext";
import ConfirmationModal from "@/components/common/ConfirmationModal";
import { safeDateTime, safeNumber } from "@/utils/apiHelpers";

interface TaskSubmissionDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  onSuccess: () => void;
  resolvedNames?: {
    companyName?: string;
    serviceName?: string;
    tierName?: string;
    assigneeName?: string;
    rateUsd?: number;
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
  const [deliverableMode, setDeliverableMode] = useState<"VIDEO_LINK" | "DOCUMENT_FILE">(
    "VIDEO_LINK"
  );
  const [videoUrl, setVideoUrl] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [originalName, setOriginalName] = useState("");
  const [submissionNotes, setSubmissionNotes] = useState("");
  const [isSubmittingWork, setIsSubmittingWork] = useState(false);

  // Approve confirmation modal state
  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [isApproving, setIsApproving] = useState(false);

  const taskId = task?.id || "";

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
      setDeliverableMode("VIDEO_LINK");
      setVideoUrl("");
      setFileUrl("");
      setOriginalName("");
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
  }, [isOpen, taskId]);

  if (!task) return null;

  const companyDisplay =
    task.company?.companyName || resolvedNames?.companyName || "Client Account";
  const serviceDisplay =
    task.service?.name || resolvedNames?.serviceName || "Production Service";
  const tierDisplay = task.tier?.name || resolvedNames?.tierName || "Standard";
  const assigneeDisplay =
    task.assignedTo?.name || resolvedNames?.assigneeName || "Unassigned";
  const rateDisplay = safeNumber(
    task.rateLockedUsd ??
      resolvedNames?.rateUsd ??
      task.defaultRateUsd ??
      task.tier?.defaultRateUsd,
    0
  );

  // Most recent submission is targeted for approval or revision feedback
  const latestSubmission = submissions.length > 0 ? submissions[0] : null;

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
        toast.error("Please provide a valid video link.");
        return;
      }
      try {
        new URL(videoUrl.trim());
      } catch {
        toast.error("Please enter a valid full URL (including https://).");
        return;
      }
    } else {
      if (!fileUrl.trim()) {
        toast.error("Please provide the document file URL.");
        return;
      }
      try {
        new URL(fileUrl.trim());
      } catch {
        toast.error("Please enter a valid document URL (including https://).");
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
        const derivedName =
          originalName.trim() ||
          fileUrl.trim().split("/").pop()?.split("?")[0] ||
          "deliverable-document.pdf";
        const fileKey = `submissions/${task.id}/${Date.now()}-${derivedName}`;
        await taskSubmissionService.submitFile(task.id, {
          fileKey,
          fileUrl: fileUrl.trim(),
          originalName: derivedName,
          notes: submissionNotes.trim() || undefined,
        });
      }

      toast.success("Deliverable submitted for review.");
      setShowSubmitWork(false);
      setVideoUrl("");
      setFileUrl("");
      setOriginalName("");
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
        {/* Status & Priority Ribbon */}
        <div className="p-4 rounded-2xl bg-bg-app border border-border-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {getStatusBadge(task.status || "PENDING")}
            {task.isUrgent && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-500/10 text-red-500 border border-red-500/20 animate-pulse">
                URGENT
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-xl">
            <DollarSign className="w-4 h-4" />
            <span>{rateDisplay.toFixed(2)} USD</span>
          </div>
        </div>

        {/* Task Context Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
              Client
            </span>
            <p className="font-bold text-text-primary mt-0.5 truncate flex items-center gap-1">
              <Building2 className="w-3 h-3 text-gray-400 shrink-0" />
              <span className="truncate">{companyDisplay}</span>
            </p>
          </div>

          <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
              Creator
            </span>
            <p className="font-bold text-text-primary mt-0.5 truncate flex items-center gap-1">
              <User className="w-3 h-3 text-gray-400 shrink-0" />
              <span className="truncate">{assigneeDisplay}</span>
            </p>
          </div>

          <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
              Deliverable Tier
            </span>
            <p className="font-bold text-text-primary mt-0.5 truncate">
              {serviceDisplay} • {tierDisplay}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-bg-app border border-border-subtle">
            <span className="text-[10px] text-gray-400 uppercase tracking-wider block">
              Posting Time
            </span>
            <p className="font-mono font-semibold text-text-primary mt-0.5 truncate flex items-center gap-1">
              <Calendar className="w-3 h-3 text-gray-400 shrink-0" />
              <span className="truncate">
                {task.postingDate || "—"} {task.postingTime || ""}
              </span>
            </p>
          </div>
        </div>

        {/* Raw Assets URL Link */}
        {task.rawAssetsUrl && (
          <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 pr-2">
              <LinkIcon className="w-4 h-4 text-brand-accent shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-bold text-gray-400 block">
                  Raw Footage &amp; Assets Folder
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
              <span>Open Folder</span>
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

          {/* Inline Deliverable Submission Form */}
          {showSubmitWork && (
            <form
              onSubmit={handleSubmitWork}
              className="p-4 rounded-2xl bg-bg-app border border-brand-accent/40 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs font-bold text-text-primary">
                  Submit Finished Deliverable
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
                    <span>Video Link</span>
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
                    <span>Document Link</span>
                  </button>
                </div>
              </div>

              {deliverableMode === "VIDEO_LINK" ? (
                <div>
                  <label className="block text-[11px] font-bold text-gray-400 uppercase mb-1">
                    Finished Video URL (YouTube, Google Drive, Vimeo)
                  </label>
                  <input
                    type="url"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/final-cut/view"
                    className="w-full h-11 px-3 rounded-xl border border-border-subtle text-xs font-mono text-text-primary outline-none bg-bg-surface focus:border-brand-accent"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase mb-1">
                      Document Cloud URL (PDF, Script, Brief)
                    </label>
                    <input
                      type="url"
                      value={fileUrl}
                      onChange={(e) => setFileUrl(e.target.value)}
                      placeholder="https://cdn.example.com/uploads/final-script.pdf"
                      className="w-full h-11 px-3 rounded-xl border border-border-subtle text-xs font-mono text-text-primary outline-none bg-bg-surface focus:border-brand-accent"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-400 uppercase mb-1">
                      Document Filename
                    </label>
                    <input
                      type="text"
                      value={originalName}
                      onChange={(e) => setOriginalName(e.target.value)}
                      placeholder="final-script.pdf"
                      className="w-full h-11 px-3 rounded-xl border border-border-subtle text-xs text-text-primary outline-none bg-bg-surface focus:border-brand-accent"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-gray-400 uppercase mb-1">
                  Delivery Notes
                </label>
                <textarea
                  rows={2}
                  value={submissionNotes}
                  onChange={(e) => setSubmissionNotes(e.target.value)}
                  placeholder="e.g. Added Amharic subtitles and sound mix."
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
                The assigned creator has not yet submitted a video link or deliverable document.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {submissions.map((sub, idx) => {
                const videoHref = sub.url || sub.videoUrl;
                const versionLabel =
                  sub.version ?? submissions.length - idx;

                return (
                  <div
                    key={sub.id}
                    className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-text-primary">
                        Version #{versionLabel}
                      </span>
                      <span className="text-[11px] text-gray-400 font-mono">
                        {safeDateTime(sub.createdAt)}
                      </span>
                    </div>

                    {videoHref && (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-bg-surface border border-border-subtle">
                        <span className="text-xs font-mono truncate max-w-[70%] text-text-primary">
                          {videoHref}
                        </span>
                        <a
                          href={videoHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[36px] px-2 text-xs font-bold text-brand-primary dark:text-brand-accent flex items-center gap-1 hover:underline shrink-0"
                        >
                          <span>Open Video</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}

                    {sub.fileUrl && (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-bg-surface border border-border-subtle">
                        <span className="text-xs font-mono truncate max-w-[70%] text-text-primary">
                          {sub.originalName || "Document Deliverable"}
                        </span>
                        <a
                          href={sub.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[36px] px-2 text-xs font-bold text-brand-primary dark:text-brand-accent flex items-center gap-1 hover:underline shrink-0"
                        >
                          <span>Open File</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}

                    {sub.notes && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 bg-bg-surface p-2.5 rounded-lg border border-border-subtle">
                        <span className="font-semibold text-text-primary">
                          Notes:{" "}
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
                  Provide actionable feedback (e.g. timestamps, audio levels, caption edits). Task will move to Revision.
                </p>
              </div>
            </div>

            <textarea
              rows={3}
              value={adminFeedback}
              onChange={(e) => setAdminFeedback(e.target.value)}
              placeholder="e.g. Please slow down the cut at 0:14 and correct the website link in the lower third."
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
        message={`Are you sure you want to approve "${task.title}"? This marks the deliverable approved and schedules a $${rateDisplay.toFixed(2)} USD payout for ${assigneeDisplay} in the upcoming payroll cycle.`}
        warningNote="Once approved, the task rate is locked and added to the 10th-of-month cycle summary."
        confirmText="Approve & Lock Payroll"
        confirmVariant="warning"
        isLoading={isApproving}
      />
    </SlidingDrawer>
  );
}

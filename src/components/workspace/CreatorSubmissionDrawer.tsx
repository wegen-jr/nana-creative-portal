"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Loader2,
  CheckCircle2,
  RotateCcw,
  UploadCloud,
  Link as LinkIcon,
  ExternalLink,
  Calendar,
  Banknote,
  Building2,
  FileText,
  AlertTriangle,
  Clock,
  Send,
  Video,
  FileImage,
  FileSpreadsheet,
  Sparkles,
  Check,
  Briefcase,
  Layers,
  Download,
  X,
  User,
} from "lucide-react";
import SlidingDrawer from "@/components/common/SlidingDrawer";
import { Task, TaskSubmission } from "@/types/api.types";
import taskSubmissionService from "@/services/taskSubmissionService";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/contexts/ToastContext";
import { formatEtb, safeDateTime, safeString } from "@/utils/apiHelpers";
import {
  deriveFilenameFromUrl,
  detectMediaKind,
  getLatestRevisionFeedback,
  getSubmissionMedia,
  getTaskStatusMeta,
  resolveTaskDetails,
  sanitizeHttpUrl,
  sortSubmissionsNewestFirst,
} from "@/utils/workspaceHelpers";

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function CreatorSubmissionDrawer() {
  const toast = useToast();
  const { user } = useAuth();
  const currentUserId = safeString(
    user?.id || (user as unknown as { sub?: string } | null)?.sub
  ).trim();
  const {
    tasks,
    submissionsByTaskId,
    companiesMap,
    servicesMap,
    tiersMap,
    payrollTasksMap,
    isSubmitDrawerOpen,
    selectedDrawerTask,
    focusSubmissionForm,
    closeSubmitDrawer,
    refreshWorkspace,
  } = useWorkspace();

  const actionableTasks = useMemo(() => {
    const priorityOrder: Record<string, number> = {
      REVISION: 0,
      PENDING: 1,
      SUBMITTED: 2,
    };
    return tasks
      .filter((t) => {
        if (!t || t.status === "APPROVED") return false;
        if (!currentUserId) return false;
        const assigneeId = safeString(
          t.assignedToId || t.userId || t.assignedTo?.id
        ).trim();
        return Boolean(assigneeId && assigneeId === currentUserId);
      })
      .sort((a, b) => {
        const pA = priorityOrder[a.status] ?? 9;
        const pB = priorityOrder[b.status] ?? 9;
        if (pA !== pB) return pA - pB;
        return safeString(a.postingDate).localeCompare(safeString(b.postingDate));
      });
  }, [tasks, currentUserId]);

  const actionableTasksRef = useRef(actionableTasks);
  const submissionsCacheRef = useRef(submissionsByTaskId);

  useEffect(() => {
    actionableTasksRef.current = actionableTasks;
  }, [actionableTasks]);

  useEffect(() => {
    submissionsCacheRef.current = submissionsByTaskId;
  }, [submissionsByTaskId]);

  const [pickedTaskId, setPickedTaskId] = useState<string>("");
  const [liveSubmissions, setLiveSubmissions] = useState<TaskSubmission[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);

  // Deliverable submission form state
  const [showForm, setShowForm] = useState(true);
  const [deliverableMode, setDeliverableMode] = useState<
    "VIDEO_LINK" | "DOCUMENT_FILE"
  >("VIDEO_LINK");
  const [videoUrl, setVideoUrl] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [originalName, setOriginalName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showExternalLinkInput, setShowExternalLinkInput] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  // Determine the active task (either passed explicitly or picked from selector)
  const activeTask: Task | null = useMemo(() => {
    if (selectedDrawerTask) {
      return (
        tasks.find((t) => t.id === selectedDrawerTask.id) || selectedDrawerTask
      );
    }
    if (pickedTaskId) {
      return tasks.find((t) => t.id === pickedTaskId) || null;
    }
    return null;
  }, [selectedDrawerTask, pickedTaskId, tasks]);

  const activeTaskId = activeTask?.id || "";

  const resolved = useMemo(() => {
    if (!activeTask) return null;
    return resolveTaskDetails(
      activeTask,
      companiesMap,
      servicesMap,
      tiersMap,
      undefined,
      payrollTasksMap
    );
  }, [activeTask, companiesMap, servicesMap, tiersMap, payrollTasksMap]);

  const defaultModeForTask =
    resolved?.assetProfile.defaultDeliverableMode || "VIDEO_LINK";
  const defaultModeRef = useRef(defaultModeForTask);

  useEffect(() => {
    defaultModeRef.current = defaultModeForTask;
    setDeliverableMode(defaultModeForTask);
  }, [defaultModeForTask]);

  // Initialize drawer state only when drawer opens or target task changes
  useEffect(() => {
    if (!isSubmitDrawerOpen) return;

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      if (selectedDrawerTask) {
        setPickedTaskId(selectedDrawerTask.id);
        setShowForm(
          selectedDrawerTask.status !== "APPROVED" &&
            (focusSubmissionForm ||
              selectedDrawerTask.status === "PENDING" ||
              selectedDrawerTask.status === "REVISION")
        );
      } else {
        const defaultTask = actionableTasksRef.current[0] || null;
        setPickedTaskId(defaultTask?.id || "");
        setShowForm(true);
      }

      setDeliverableMode(defaultModeRef.current);
      setVideoUrl("");
      setFileUrl("");
      setOriginalName("");
      setSelectedFile(null);
      setShowExternalLinkInput(false);
      setIsDragging(false);
      setNotes("");
      setFormError(null);
      setUploadProgress(0);
    });

    return () => {
      cancelled = true;
    };
  }, [isSubmitDrawerOpen, selectedDrawerTask, focusSubmissionForm]);

  const loadTaskSubmissions = useCallback(async (taskId: string) => {
    if (!taskId) {
      setLiveSubmissions([]);
      return;
    }

    const cached = submissionsCacheRef.current[taskId];
    if (Array.isArray(cached) && cached.length > 0) {
      setLiveSubmissions(cached);
    }

    setLoadingSubs(true);
    try {
      const data = await taskSubmissionService.getSubmissionsByTaskId(taskId);
      setLiveSubmissions(
        sortSubmissionsNewestFirst(Array.isArray(data) ? data : [])
      );
    } catch {
      setLiveSubmissions(Array.isArray(cached) ? cached : []);
    } finally {
      setLoadingSubs(false);
    }
  }, []);

  useEffect(() => {
    if (!isSubmitDrawerOpen || !activeTaskId) {
      return;
    }
    let cancelled = false;

    void Promise.resolve().then(async () => {
      if (cancelled) return;
      await loadTaskSubmissions(activeTaskId);
    });

    return () => {
      cancelled = true;
    };
  }, [isSubmitDrawerOpen, activeTaskId, loadTaskSubmissions]);

  // Smooth simulated progress bar while awaiting live network submission
  useEffect(() => {
    if (!isSubmitting) return;
    const timer = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 88) return prev;
        return prev + 14;
      });
    }, 180);
    return () => clearInterval(timer);
  }, [isSubmitting]);

  const statusMeta = useMemo(
    () => getTaskStatusMeta(activeTask?.status),
    [activeTask?.status]
  );

  const revisionBanner = useMemo(() => {
    if (!activeTask) return null;
    const feedback = getLatestRevisionFeedback(liveSubmissions);
    if (activeTask.status === "REVISION" || feedback) {
      return feedback;
    }
    return null;
  }, [activeTask, liveSubmissions]);

  const validatedVideoPreview = useMemo(
    () => sanitizeHttpUrl(videoUrl),
    [videoUrl]
  );
  const validatedFilePreview = useMemo(
    () => sanitizeHttpUrl(fileUrl),
    [fileUrl]
  );
  const resolvedDocFilename = useMemo(() => {
    if (originalName.trim()) return originalName.trim();
    if (validatedFilePreview) {
      return deriveFilenameFromUrl(validatedFilePreview, "deliverable-file");
    }
    return "";
  }, [originalName, validatedFilePreview]);

  const handleFileUrlChange = (val: string) => {
    setFileUrl(val);
    setFormError(null);
    if (!originalName.trim()) {
      const valid = sanitizeHttpUrl(val);
      if (valid) {
        const guessed = deriveFilenameFromUrl(valid, "");
        if (guessed) setOriginalName(guessed);
      }
    }
  };

  const handlePickedFile = (file: File | null) => {
    setSelectedFile(file);
    setFormError(null);
    if (file) {
      setOriginalName(file.name);
    }
  };

  const handleSubmitDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!activeTask) {
      setFormError("Please select an assigned task first.");
      return;
    }

    const taskAssigneeId = safeString(
      activeTask.assignedToId || activeTask.userId || activeTask.assignedTo?.id
    ).trim();
    if (currentUserId && taskAssigneeId && taskAssigneeId !== currentUserId) {
      setFormError("Only the assigned staff member can submit to this task.");
      return;
    }

    if (activeTask.status === "APPROVED") {
      setFormError("This task has already been approved and locked.");
      return;
    }

    if (deliverableMode === "VIDEO_LINK") {
      const validUrl = sanitizeHttpUrl(videoUrl);
      if (!validUrl) {
        setFormError(
          "Please enter a valid video URL starting with https:// or http://."
        );
        return;
      }
    } else {
      const validExternalUrl = sanitizeHttpUrl(fileUrl);
      if (!selectedFile && !validExternalUrl) {
        setFormError("Please select a file to upload or attach an external document link.");
        return;
      }
      if (selectedFile && !validExternalUrl) {
        const uploadEndpoint = process.env.NEXT_PUBLIC_UPLOAD_ENDPOINT?.trim();
        if (!uploadEndpoint) {
          setShowExternalLinkInput(true);
          setFormError(
            "Direct file storage upload is not yet enabled on the server. Please paste a shared document link (Google Drive, Dropbox, etc.) below to submit."
          );
          return;
        }
      }
    }

    setIsSubmitting(true);
    setUploadProgress(22);

    try {
      if (deliverableMode === "VIDEO_LINK") {
        const validUrl = sanitizeHttpUrl(videoUrl)!;
        await taskSubmissionService.submitLink(activeTask.id, {
          url: validUrl,
          notes: notes.trim() || undefined,
        });
      } else {
        let finalFileUrl = sanitizeHttpUrl(fileUrl) || "";
        let finalFileKey = "";
        let finalName =
          originalName.trim() ||
          selectedFile?.name ||
          (finalFileUrl
            ? deriveFilenameFromUrl(finalFileUrl, "deliverable-document.pdf")
            : "deliverable-document.pdf");

        const uploadEndpoint = process.env.NEXT_PUBLIC_UPLOAD_ENDPOINT?.trim();
        if (selectedFile && !finalFileUrl && uploadEndpoint) {
          const formData = new FormData();
          formData.append("file", selectedFile);
          const uploadRes = await fetch(uploadEndpoint, {
            method: "POST",
            body: formData,
          });
          if (!uploadRes.ok) {
            throw new Error("File upload failed. Please try again or attach a shared link.");
          }
          const uploaded = (await uploadRes.json()) as {
            fileKey?: string;
            fileUrl?: string;
            originalName?: string;
          };
          finalFileUrl = safeString(uploaded.fileUrl).trim();
          finalFileKey = safeString(uploaded.fileKey).trim();
          finalName = safeString(uploaded.originalName).trim() || finalName;
        }

        if (!finalFileUrl) {
          throw new Error("Please attach a shared document link to submit.");
        }

        if (!finalFileKey) {
          const cleanSlug = finalName
            .toLowerCase()
            .replace(/[^a-z0-9._-]+/g, "-")
            .slice(0, 80);
          finalFileKey = `submissions/${activeTask.id}/${Date.now()}-${
            cleanSlug || "deliverable"
          }`;
        }

        await taskSubmissionService.submitFile(activeTask.id, {
          fileKey: finalFileKey,
          fileUrl: finalFileUrl,
          originalName: finalName,
          notes: notes.trim() || undefined,
        });
      }

      setUploadProgress(100);
      toast.success(
        activeTask.status === "REVISION"
          ? "Revision submitted for admin review"
          : "Deliverable submitted for admin review"
      );

      setVideoUrl("");
      setFileUrl("");
      setOriginalName("");
      setNotes("");
      setShowForm(false);
      closeSubmitDrawer();

      await refreshWorkspace(false);
    } catch (err: unknown) {
      toast.handleApiError(err);
      setUploadProgress(0);
    } finally {
      setIsSubmitting(false);
    }
  };

  const rawAssetsHref = sanitizeHttpUrl(activeTask?.rawAssetsUrl);

  const renderPreviewIcon = (urlOrName: string) => {
    const kind = detectMediaKind(urlOrName);
    switch (kind) {
      case "video":
        return <Video className="w-4 h-4 text-blue-500 shrink-0" />;
      case "image":
        return <FileImage className="w-4 h-4 text-purple-500 shrink-0" />;
      case "doc":
        return <FileSpreadsheet className="w-4 h-4 text-emerald-500 shrink-0" />;
      default:
        return <FileText className="w-4 h-4 text-brand-accent shrink-0" />;
    }
  };

  return (
    <SlidingDrawer
      isOpen={isSubmitDrawerOpen}
      onClose={closeSubmitDrawer}
      title={
        selectedDrawerTask
          ? safeString(activeTask?.title, "Task Deliverable")
          : "Submit Deliverable"
      }
      subtitle={
        resolved
          ? `${resolved.companyName} • ${resolved.serviceName} (${resolved.tierName})`
          : "Select an assigned task and deliver your finished cut or asset."
      }
      widthClass="sm:max-w-xl"
    >
      <div className="space-y-6">
        {/* Global Task Selector when launched from Header CTA or Submissions page */}
        {!selectedDrawerTask && (
          <div className="p-4 rounded-2xl bg-bg-app border border-border-subtle space-y-2.5">
            <label
              htmlFor="workspace-task-selector"
              className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5"
            >
              <Briefcase className="w-3.5 h-3.5 text-brand-accent" />
              <span>Select Assigned Task</span>
            </label>

            {actionableTasks.length === 0 ? (
              <div className="p-3 rounded-xl bg-bg-surface border border-border-subtle text-xs text-gray-500 dark:text-gray-400">
                You have no open or revision tasks awaiting submission right now.
              </div>
            ) : (
              <select
                id="workspace-task-selector"
                value={pickedTaskId}
                onChange={(e) => {
                  setPickedTaskId(e.target.value);
                  setFormError(null);
                  setShowForm(true);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-bg-surface border border-border-subtle focus:border-brand-accent focus:ring-1 focus:ring-brand-accent text-xs sm:text-sm font-semibold text-text-primary outline-none cursor-pointer"
              >
                {actionableTasks.map((t) => {
                  const info = resolveTaskDetails(
                    t,
                    companiesMap,
                    servicesMap,
                    tiersMap
                  );
                  const tag =
                    t.status === "REVISION"
                      ? " [Revision Needed]"
                      : t.status === "SUBMITTED"
                      ? " [Submitted]"
                      : "";
                  return (
                    <option
                      key={t.id}
                      value={t.id}
                      className="bg-bg-surface text-text-primary"
                    >
                      {safeString(t.title, t.id)} — {info.companyName}
                      {tag}
                    </option>
                  );
                })}
              </select>
            )}
          </div>
        )}

        {activeTask && resolved ? (
          <>
            {/* Status, Department & Locked ETB Rate Ribbon */}
            <div className="p-4 rounded-2xl bg-bg-app border border-border-subtle flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${statusMeta.pillClass}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                  />
                  <span>{statusMeta.label}</span>
                </span>

                {resolved.assetProfile.hasDepartment && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${resolved.assetProfile.badgeClass}`}
                  >
                    <Layers className="w-3 h-3" />
                    <span>{resolved.assetProfile.departmentName}</span>
                  </span>
                )}

                {activeTask.isUrgent && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-500/10 text-red-500 border border-red-500/25 animate-pulse">
                    <AlertTriangle className="w-3 h-3" />
                    <span>URGENT</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-xl">
                <Banknote className="w-4 h-4" />
                <span>{formatEtb(resolved.rateEtb)}</span>
              </div>
            </div>

            {/* Highlighted Admin Revision Notes Banner */}
            {(activeTask.status === "REVISION" || revisionBanner) && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      Admin Revision Feedback
                    </span>
                  </div>
                  {revisionBanner?.version && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300">
                      From Version #{revisionBanner.version}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-100 leading-relaxed whitespace-pre-wrap">
                  {revisionBanner?.feedback ||
                    "Revisions were requested on your latest submission. Please review the brief and upload an updated deliverable."}
                </p>
              </div>
            )}

            {/* Task Context Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Client Company
                </span>
                <p className="font-bold text-text-primary mt-1 flex items-center gap-1.5 truncate">
                  <Building2 className="w-3.5 h-3.5 text-brand-accent shrink-0" />
                  <span className="truncate">{resolved.companyName}</span>
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Assigned Creator
                </span>
                <p className="font-bold text-text-primary mt-1 flex items-center gap-1.5 truncate">
                  <User className="w-3.5 h-3.5 text-brand-accent shrink-0" />
                  <span className="truncate">
                    {resolved.assigneeName !== "—"
                      ? resolved.assigneeName
                      : safeString(user?.name, "Assigned to you")}
                  </span>
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Service &amp; Tier
                </span>
                <p className="font-bold text-text-primary mt-1 truncate">
                  {resolved.assetProfile.departmentName}
                  {resolved.tierName !== "—" ? ` • ${resolved.tierName}` : ""}
                </p>
                {(resolved.assetProfile.departmentCategory ||
                  resolved.assetProfile.departmentDescription) && (
                  <p className="text-[10px] text-gray-400 truncate mt-0.5">
                    {[
                      resolved.assetProfile.departmentCategory,
                      resolved.assetProfile.departmentDescription,
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Creator Deadline
                </span>
                <p
                  className={`font-mono font-bold mt-1 flex items-center gap-1.5 ${
                    resolved.isOverdue ? "text-red-500" : "text-text-primary"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{resolved.deadlineDisplay}</span>
                  {resolved.isOverdue && (
                    <span className="text-[10px] font-sans font-bold uppercase px-1.5 py-0.5 rounded bg-red-500/10 text-red-500">
                      Due
                    </span>
                  )}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Scheduled Posting
                </span>
                <p className="font-mono font-semibold text-text-primary mt-1 flex items-center gap-1.5 truncate">
                  <Calendar className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span className="truncate">{resolved.postingDisplay}</span>
                </p>
              </div>
            </div>

            {/* Metadata Chips if present */}
            {resolved.metadataEntries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {resolved.metadataEntries.map((item) => (
                  <span
                    key={`${item.label}-${item.value}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-app border border-border-subtle text-xs"
                  >
                    <span className="text-gray-400 font-medium">
                      {item.label}:
                    </span>
                    <span className="font-bold text-text-primary">
                      {item.value}
                    </span>
                  </span>
                ))}
              </div>
            )}

            {/* Service-Adapted Source Assets URL */}
            {rawAssetsHref && (
              <div className="p-3.5 rounded-xl bg-bg-app border border-border-subtle flex items-center justify-between gap-3">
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
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0"
                >
                  <span>{resolved.assetProfile.sourceAssetActionLabel}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            {/* Creative Brief */}
            {activeTask.brief && (
              <div className="p-4 rounded-2xl bg-bg-app border border-border-subtle space-y-1.5">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                  Task Brief &amp; Requirements
                </span>
                <p className="text-xs sm:text-sm text-text-primary leading-relaxed whitespace-pre-wrap">
                  {activeTask.brief}
                </p>
              </div>
            )}

            {/* Approved State Notice vs Submission Form */}
            {activeTask.status === "APPROVED" ? (
              <div className="p-4 rounded-2xl bg-[#0B3B24] text-[#F7F9F8] border border-[#8CC63F]/40 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#8CC63F]/20 text-[#8CC63F] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-extrabold text-[#8CC63F]">
                    Approved &amp; Locked for Payroll
                  </p>
                  <p className="text-xs text-gray-200 mt-0.5">
                    This task has been signed off for {formatEtb(resolved.rateEtb)} in the active payout cycle.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-brand-accent" />
                    <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
                      {activeTask.status === "REVISION"
                        ? `Submit Revised ${resolved.assetProfile.departmentName} Deliverable`
                        : `${resolved.assetProfile.departmentName} Deliverable Submission`}
                    </h3>
                  </div>

                  {!showForm && (
                    <button
                      type="button"
                      onClick={() => setShowForm(true)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary text-xs font-bold transition-colors cursor-pointer"
                    >
                      + Upload New Version
                    </button>
                  )}
                </div>

                {showForm && (
                  <form
                    onSubmit={handleSubmitDeliverable}
                    className="p-4 sm:p-5 rounded-2xl bg-bg-app border border-brand-accent/40 space-y-4 shadow-sm"
                  >
                    {/* Department-Locked Deliverable Workflow Indicator */}
                    <div
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                        deliverableMode === "DOCUMENT_FILE"
                          ? "bg-purple-500/10 border-purple-500/25 text-purple-700 dark:text-purple-300"
                          : "bg-blue-500/10 border-blue-500/25 text-blue-700 dark:text-blue-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {deliverableMode === "DOCUMENT_FILE" ? (
                          <FileText className="w-4 h-4 shrink-0" />
                        ) : (
                          <Video className="w-4 h-4 shrink-0" />
                        )}
                        <span className="font-bold truncate">
                          {deliverableMode === "DOCUMENT_FILE"
                            ? "Document / File Deliverable"
                            : "Video Link Deliverable"}
                        </span>
                      </div>
                      {resolved.assetProfile.hasDepartment && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${resolved.assetProfile.badgeClass}`}
                        >
                          {resolved.assetProfile.departmentName}
                        </span>
                      )}
                    </div>

                    {formError && (
                      <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium">
                        {formError}
                      </div>
                    )}

                    {deliverableMode === "VIDEO_LINK" ? (
                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="creator-video-url"
                            className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5"
                          >
                            {resolved.assetProfile.linkInputLabel}
                          </label>
                          <input
                            id="creator-video-url"
                            type="url"
                            required
                            value={videoUrl}
                            onChange={(e) => {
                              setVideoUrl(e.target.value);
                              setFormError(null);
                            }}
                            placeholder={
                              resolved.assetProfile.linkInputPlaceholder
                            }
                            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-border-subtle bg-bg-surface text-xs sm:text-sm font-mono text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
                          />
                        </div>

                        {validatedVideoPreview && (
                          <div className="p-3 rounded-xl bg-bg-surface border border-[#8CC63F]/40 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                                <Video className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[11px] font-bold text-text-primary flex items-center gap-1">
                                  <Check className="w-3 h-3 text-[#8CC63F]" />
                                  <span>
                                    {resolved.assetProfile.deliverableLinkBadge}{" "}
                                    Ready
                                  </span>
                                </p>
                                <p className="text-[11px] font-mono text-gray-400 truncate">
                                  {validatedVideoPreview}
                                </p>
                              </div>
                            </div>
                            <a
                              href={validatedVideoPreview}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-bg-app border border-border-subtle text-xs font-bold text-brand-primary dark:text-brand-accent hover:underline flex items-center gap-1 shrink-0"
                            >
                              <span>Test Link</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Drag-and-Drop File Picker */}
                        <div>
                          <label className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5">
                            Upload Deliverable File
                          </label>
                          <label
                            htmlFor="creator-file-picker"
                            onDragOver={(e) => {
                              e.preventDefault();
                              setIsDragging(true);
                            }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={(e) => {
                              e.preventDefault();
                              setIsDragging(false);
                              const dropped = e.dataTransfer.files?.[0] || null;
                              handlePickedFile(dropped);
                            }}
                            className={`flex flex-col items-center justify-center gap-1.5 p-4 rounded-xl border-2 border-dashed transition-all cursor-pointer text-center min-h-[104px] ${
                              isDragging
                                ? "border-[#8CC63F] bg-[#8CC63F]/10"
                                : "border-border-subtle bg-bg-surface hover:border-[#8CC63F]/60"
                            }`}
                          >
                            <UploadCloud className="w-6 h-6 text-[#8CC63F]" />
                            <span className="text-xs font-bold text-text-primary">
                              {selectedFile
                                ? selectedFile.name
                                : "Drag & drop your file here, or click to browse"}
                            </span>
                            <span className="text-[11px] text-gray-400">
                              {selectedFile
                                ? `${formatFileSize(selectedFile.size)} • Selected for submission`
                                : "Supports PDF, DOCX, TXT, ZIP, XLSX, PPTX, PNG, JPG"}
                            </span>
                            <input
                              id="creator-file-picker"
                              type="file"
                              accept=".pdf,.doc,.docx,.txt,.zip,.csv,.xlsx,.pptx,.png,.jpg,.jpeg,.webp"
                              className="hidden"
                              onChange={(e) =>
                                handlePickedFile(e.target.files?.[0] || null)
                              }
                            />
                          </label>

                          {selectedFile && (
                            <div className="mt-2.5 p-3 rounded-xl bg-bg-surface border border-[#8CC63F]/40 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {renderPreviewIcon(selectedFile.name)}
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-text-primary truncate">
                                    {selectedFile.name}
                                  </p>
                                  <p className="text-[10px] font-mono text-gray-400">
                                    {formatFileSize(selectedFile.size)}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handlePickedFile(null)}
                                className="min-w-[36px] min-h-[36px] p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
                                aria-label="Remove selected file"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Optional External Document Link Toggle */}
                        <div>
                          <button
                            type="button"
                            onClick={() => setShowExternalLinkInput((v) => !v)}
                            className="text-xs font-semibold text-brand-primary dark:text-[#8CC63F] hover:underline cursor-pointer inline-flex items-center gap-1.5 py-1"
                          >
                            <LinkIcon className="w-3.5 h-3.5" />
                            <span>
                              {showExternalLinkInput
                                ? "Hide external document link"
                                : "Or attach an external document link instead"}
                            </span>
                          </button>

                          {showExternalLinkInput && (
                            <div className="mt-2 space-y-2.5">
                              <input
                                id="creator-file-url"
                                type="url"
                                value={fileUrl}
                                onChange={(e) => handleFileUrlChange(e.target.value)}
                                placeholder="https://drive.google.com/file/..."
                                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-border-subtle bg-bg-surface text-xs sm:text-sm font-mono text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
                              />
                              <input
                                id="creator-file-name"
                                type="text"
                                value={originalName}
                                onChange={(e) => setOriginalName(e.target.value)}
                                placeholder="Optional display filename (e.g. final-script.pdf)"
                                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-border-subtle bg-bg-surface text-xs sm:text-sm text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent"
                              />
                            </div>
                          )}
                        </div>

                        {validatedFilePreview && (
                          <div className="p-3 rounded-xl bg-bg-surface border border-[#8CC63F]/40 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-bg-app border border-border-subtle flex items-center justify-center shrink-0">
                                {renderPreviewIcon(
                                  resolvedDocFilename || validatedFilePreview
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-text-primary truncate">
                                  {resolvedDocFilename ||
                                    resolved.assetProfile.deliverableFileBadge}
                                </p>
                                <p className="text-[11px] font-mono text-gray-400 truncate">
                                  {validatedFilePreview}
                                </p>
                              </div>
                            </div>
                            <a
                              href={validatedFilePreview}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={resolvedDocFilename || undefined}
                              className="min-h-[36px] px-2.5 py-1 rounded-lg bg-bg-app border border-border-subtle text-xs font-bold text-brand-primary dark:text-brand-accent hover:underline flex items-center gap-1 shrink-0"
                            >
                              <Download className="w-3 h-3" />
                              <span>Download</span>
                            </a>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Service-Adapted Deliverable Notes */}
                    <div>
                      <label
                        htmlFor="creator-deliverable-notes"
                        className="block text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1.5"
                      >
                        {resolved.assetProfile.notesLabel}
                      </label>
                      <textarea
                        id="creator-deliverable-notes"
                        rows={3}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={
                          activeTask.status === "REVISION"
                            ? "Describe the updates you made based on the revision feedback..."
                            : resolved.assetProfile.notesPlaceholder
                        }
                        className="w-full p-3 rounded-xl border border-border-subtle bg-bg-surface text-xs sm:text-sm text-text-primary outline-none focus:border-brand-accent focus:ring-1 focus:ring-brand-accent resize-none"
                      />
                    </div>

                    {/* Submission Progress Bar */}
                    {isSubmitting && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-brand-primary dark:text-brand-accent">
                          <span>Sending deliverable for review...</span>
                          <span className="font-mono">{uploadProgress}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-bg-surface border border-border-subtle overflow-hidden">
                          <div
                            className="h-full bg-[#8CC63F] transition-all duration-200 rounded-full"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                      {liveSubmissions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowForm(false)}
                          disabled={isSubmitting}
                          className="min-h-[44px] px-4 py-2 rounded-xl border border-border-subtle text-xs font-bold text-gray-500 hover:text-text-primary cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary text-xs font-bold tracking-wide shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {isSubmitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        <span>
                          {activeTask.status === "REVISION"
                            ? "Submit Revision"
                            : "Submit Deliverable"}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Versioned Submission History */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-brand-accent" />
                <h3 className="text-xs font-bold text-text-primary uppercase tracking-wider">
                  Submission History ({liveSubmissions.length})
                </h3>
              </div>

              {loadingSubs ? (
                <div className="p-6 rounded-2xl bg-bg-app border border-border-subtle flex items-center justify-center gap-2 text-xs text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin text-brand-accent" />
                  <span>Loading submission history...</span>
                </div>
              ) : liveSubmissions.length === 0 ? (
                <div className="p-6 rounded-2xl bg-bg-app border border-border-subtle text-center text-gray-400 space-y-1.5">
                  <UploadCloud className="w-7 h-7 mx-auto text-gray-300 dark:text-gray-600" />
                  <p className="text-xs font-semibold text-text-primary">
                    No deliverables submitted yet
                  </p>
                  <p className="text-[11px]">
                    {resolved.assetProfile.emptyDeliverableHint}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {liveSubmissions.map((sub, idx) => {
                    const media = getSubmissionMedia(
                      sub,
                      resolved.assetProfile
                    );
                    const versionLabel =
                      sub.version ?? liveSubmissions.length - idx;

                    return (
                      <div
                        key={sub.id}
                        className="p-4 rounded-xl bg-bg-app border border-border-subtle space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold text-text-primary">
                              Version #{versionLabel}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${resolved.assetProfile.badgeClass}`}
                            >
                              {media.isVideo
                                ? resolved.assetProfile.deliverableLinkBadge
                                : media.isFile
                                ? resolved.assetProfile.deliverableFileBadge
                                : resolved.assetProfile.notesOnlyLabel}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-gray-400">
                            {safeDateTime(sub.createdAt)}
                          </span>
                        </div>

                        {media.href && (
                          <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-bg-surface border border-border-subtle">
                            <div className="flex items-center gap-2 min-w-0">
                              {media.isVideo ? (
                                <Video className="w-4 h-4 text-blue-500 shrink-0" />
                              ) : (
                                <FileText className="w-4 h-4 text-purple-500 shrink-0" />
                              )}
                              <span className="text-xs font-mono truncate text-text-primary">
                                {media.isVideo
                                  ? media.href
                                  : sub.originalName || media.label}
                              </span>
                            </div>

                            <a
                              href={media.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={media.isFile ? media.downloadName : undefined}
                              className="min-h-[36px] px-2.5 text-xs font-bold text-brand-primary dark:text-brand-accent flex items-center gap-1 hover:underline shrink-0"
                            >
                              {media.isFile ? (
                                <>
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download File</span>
                                </>
                              ) : (
                                <>
                                  <span>Open Video Link</span>
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </>
                              )}
                            </a>
                          </div>
                        )}

                        {sub.notes && (
                          <p className="text-xs text-gray-600 dark:text-gray-300 bg-bg-surface p-2.5 rounded-lg border border-border-subtle">
                            <span className="font-bold text-text-primary">
                              {resolved.assetProfile.notesLabel}:{" "}
                            </span>
                            {sub.notes}
                          </p>
                        )}

                        {sub.adminFeedback && (
                          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-xs">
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
          </>
        ) : (
          actionableTasks.length > 0 && (
            <div className="p-8 text-center text-xs text-gray-400">
              Choose an assigned task above to view its brief and submit a deliverable.
            </div>
          )
        )}
      </div>
    </SlidingDrawer>
  );
}

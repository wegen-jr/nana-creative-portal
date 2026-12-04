"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  CheckSquare,
  Clock,
  RotateCcw,
  CheckCircle2,
  RefreshCw,
  Send,
  ArrowRight,
  Building2,
  Calendar,
  Banknote,
  AlertTriangle,
  AlertCircle,
  Video,
  FileText,
  ExternalLink,
  Layers,
  Wallet,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import AnimatedCounter from "@/components/dashboard/AnimatedCounter";
import { formatEtb, safeDateTime, safeString } from "@/utils/apiHelpers";
import {
  getLatestRevisionFeedback,
  getSubmissionMedia,
  getTaskStatusMeta,
  resolveTaskDetails,
} from "@/utils/workspaceHelpers";

export default function WorkspaceOverviewPage() {
  const { user } = useAuth();
  const {
    tasks,
    submissionsByTaskId,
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

  const firstName =
    safeString(user?.name).trim().split(" ").filter(Boolean)[0] ||
    safeString(user?.email).trim().split("@")[0] ||
    "";

  // Prioritize active tasks needing action: Revision -> Pending -> Submitted
  const activeTasks = [...tasks]
    .filter((t) => t && t.status !== "APPROVED")
    .sort((a, b) => {
      const rank: Record<string, number> = {
        REVISION: 0,
        PENDING: 1,
        SUBMITTED: 2,
      };
      const rA = rank[a.status] ?? 9;
      const rB = rank[b.status] ?? 9;
      if (rA !== rB) return rA - rB;
      if (a.isUrgent && !b.isUrgent) return -1;
      if (!a.isUrgent && b.isUrgent) return 1;
      return safeString(a.postingDate).localeCompare(safeString(b.postingDate));
    })
    .slice(0, 6);

  const recentSubmissions = submissionsWithTasks.slice(0, 6);

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.08 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.35, ease: "easeOut" as const },
    },
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 sm:space-y-10">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2 h-2 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-[11px] font-bold tracking-widest uppercase text-brand-primary dark:text-brand-accent font-mono">
              Workspace Overview
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Track your assigned creative tasks, deliver final edits or documents, respond to revision requests, and monitor approved payouts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void refreshWorkspace(true)}
            disabled={isRefreshing}
            className="p-3 rounded-2xl border border-border-subtle bg-bg-surface text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-all flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50 min-h-[44px] shadow-sm"
            title="Refresh workspace"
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
            className="px-5 py-3 rounded-2xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md hover:shadow-lg transition-all duration-300 flex items-center gap-2 cursor-pointer hover:-translate-y-0.5 min-h-[44px]"
          >
            <Send className="w-4 h-4" />
            <span>Submit Deliverable</span>
          </button>
        </div>
      </div>

      {/* Non-blocking Error Banner */}
      {loadError && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-amber-700 dark:text-amber-300">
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

      {/* Spacious KPI Strip */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6"
      >
        {/* 1. Assigned Tasks */}
        <motion.div variants={itemVariants}>
          <Link
            href="/workspace/tasks"
            className="group block bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Assigned Tasks
              </span>
              <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-primary dark:text-brand-accent flex items-center justify-center">
                <CheckSquare className="w-5 h-5 text-brand-accent" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline justify-between">
              <div className="text-3xl font-extrabold text-text-primary tracking-tight">
                {loading ? (
                  <div className="h-9 w-16 bg-border-subtle animate-pulse rounded" />
                ) : (
                  <AnimatedCounter value={metrics.assignedCount} />
                )}
              </div>
              <span className="text-[11px] font-bold text-brand-primary dark:text-brand-accent flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                <span>View Tasks</span>
                <ArrowRight className="w-3 h-3" />
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Total deliverables in your queue
            </p>
          </Link>
        </motion.div>

        {/* 2. Awaiting Review */}
        <motion.div variants={itemVariants}>
          <Link
            href="/workspace/submissions"
            className="group block bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Awaiting Review
              </span>
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline justify-between">
              <div className="text-3xl font-extrabold text-blue-600 dark:text-blue-400 tracking-tight">
                {loading ? (
                  <div className="h-9 w-16 bg-border-subtle animate-pulse rounded" />
                ) : (
                  <AnimatedCounter value={metrics.awaitingReviewCount} />
                )}
              </div>
              <span className="text-[11px] font-bold text-blue-500 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                <span>Track Status</span>
                <ArrowRight className="w-3 h-3" />
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Submitted for admin sign-off
            </p>
          </Link>
        </motion.div>

        {/* 3. Revision Needed */}
        <motion.div variants={itemVariants}>
          <Link
            href="/workspace/submissions"
            className={`group block bg-bg-surface rounded-2xl border p-6 shadow-sm hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300 ${
              metrics.revisionNeededCount > 0
                ? "border-amber-500/40"
                : "border-border-subtle"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Revision Needed
              </span>
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                <RotateCcw className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline justify-between">
              <div className="text-3xl font-extrabold text-amber-500 tracking-tight">
                {loading ? (
                  <div className="h-9 w-16 bg-border-subtle animate-pulse rounded" />
                ) : (
                  <AnimatedCounter value={metrics.revisionNeededCount} />
                )}
              </div>
              <span className="text-[11px] font-bold text-amber-500 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                <span>{metrics.revisionNeededCount > 0 ? "Action Needed" : "All Clear"}</span>
                <ArrowRight className="w-3 h-3" />
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Flagged with reviewer feedback
            </p>
          </Link>
        </motion.div>

        {/* 4. Approved Deliverables */}
        <motion.div variants={itemVariants}>
          <Link
            href="/workspace/earnings"
            className="group block bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm hover:shadow-card-hover hover:-translate-y-1 transition-all duration-300"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Approved Deliverables
              </span>
              <div className="w-10 h-10 rounded-xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center shadow-sm">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-4 flex items-baseline justify-between">
              <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight">
                {loading ? (
                  <div className="h-9 w-16 bg-border-subtle animate-pulse rounded" />
                ) : (
                  <AnimatedCounter value={metrics.approvedCount} />
                )}
              </div>
              <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Wallet className="w-3.5 h-3.5" />
                <span>{formatEtb(metrics.approvedLockedEtb)}</span>
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Greenlit • Active cycle ETB payout
            </p>
          </Link>
        </motion.div>
      </motion.div>

      {/* Active Assigned Tasks & Recent Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Active Assigned Tasks */}
        <div className="lg:col-span-7 bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden flex flex-col">
          <div className="p-6 border-b border-border-subtle flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-text-primary tracking-tight">
                Active Assigned Tasks
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Prioritized tasks awaiting delivery, revision, or sign-off.
              </p>
            </div>
            <Link
              href="/workspace/tasks"
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-xs font-bold text-brand-primary dark:text-brand-accent flex items-center gap-1 shrink-0 transition-colors"
            >
              <span>All Tasks</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-border-subtle flex-1">
            {loading ? (
              <div className="p-8 space-y-4">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-20 rounded-xl bg-bg-app animate-pulse border border-border-subtle"
                  />
                ))}
              </div>
            ) : activeTasks.length === 0 ? (
              <div className="p-10 text-center space-y-3 text-gray-400">
                <CheckCircle2 className="w-10 h-10 mx-auto text-[#8CC63F]/60" />
                <p className="text-sm font-bold text-text-primary">
                  {tasks.length === 0
                    ? "No tasks assigned yet"
                    : "All assigned tasks are approved"}
                </p>
                <p className="text-xs max-w-sm mx-auto text-gray-500 dark:text-gray-400">
                  {tasks.length === 0
                    ? "New tasks assigned to you by the production team will appear here automatically."
                    : "Every deliverable in your pipeline has been greenlit for payout."}
                </p>
              </div>
            ) : (
              activeTasks.map((task) => {
                const info = resolveTaskDetails(
                  task,
                  companiesMap,
                  servicesMap,
                  tiersMap,
                  undefined,
                  payrollTasksMap,
                  submissionsByTaskId[task.id]?.[0]
                );
                const statusMeta = getTaskStatusMeta(task.status);
                const taskSubs = submissionsByTaskId[task.id] || [];
                const revisionFeedback =
                  task.status === "REVISION"
                    ? getLatestRevisionFeedback(taskSubs)
                    : null;

                return (
                  <div
                    key={task.id}
                    onClick={() => openDetailsDrawer({ task })}
                    className="p-5 hover:bg-border-subtle/20 transition-colors cursor-pointer space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusMeta.pillClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                            />
                            <span>{statusMeta.label}</span>
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${info.assetProfile.badgeClass}`}
                          >
                            <Layers className="w-2.5 h-2.5" />
                            <span>{info.assetProfile.departmentName}</span>
                          </span>

                          {task.isUrgent && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/10 text-red-500 border border-red-500/20">
                              <AlertTriangle className="w-3 h-3" />
                              <span>URGENT</span>
                            </span>
                          )}

                          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 flex items-center gap-1 truncate">
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span className="truncate">{info.companyName}</span>
                          </span>
                        </div>

                        <h3 className="font-bold text-text-primary text-sm sm:text-base truncate">
                          {safeString(task.title, "—")}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400">
                          {info.tierName !== "—" && (
                            <span className="flex items-center gap-1">
                              <span>Tier: {info.tierName}</span>
                            </span>
                          )}
                          <span
                            className={`flex items-center gap-1 font-mono ${
                              info.isOverdue ? "text-red-500 font-bold" : ""
                            }`}
                          >
                            <Calendar className="w-3 h-3" />
                            <span>Due {info.deadlineDisplay}</span>
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs">
                          <Banknote className="w-3.5 h-3.5" />
                          <span>{formatEtb(info.rateEtb)}</span>
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetailsDrawer({ task })}
                            className="min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-brand-primary dark:hover:text-brand-accent hover:bg-brand-primary/5 dark:hover:bg-brand-accent/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              openSubmitDrawer({
                                task,
                                focusForm: task.status !== "SUBMITTED",
                              })
                            }
                            className={`min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                              task.status === "REVISION"
                                ? "bg-amber-600 hover:bg-amber-700 text-white shadow-sm"
                                : task.status === "SUBMITTED"
                                ? "bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-text-primary"
                                : "bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary shadow-sm"
                            }`}
                          >
                            {task.status === "REVISION" ? (
                              <>
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Submit Revision</span>
                              </>
                            ) : task.status === "SUBMITTED" ? (
                              <>
                                <Clock className="w-3.5 h-3.5" />
                                <span>View Work</span>
                              </>
                            ) : (
                              <>
                                <Send className="w-3.5 h-3.5" />
                                <span>Submit Work</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {revisionFeedback && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
                        <RotateCcw className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        <p className="line-clamp-2 leading-relaxed">
                          <span className="font-bold">Revision Note: </span>
                          {revisionFeedback.feedback}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Recent Submissions */}
        <div className="lg:col-span-5 bg-bg-surface rounded-2xl border border-border-subtle shadow-sm overflow-hidden flex flex-col">
          <div className="p-6 border-b border-border-subtle flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-text-primary tracking-tight">
                Recent Submissions
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Latest deliverable reviews &amp; status updates.
              </p>
            </div>
            <Link
              href="/workspace/submissions"
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-bg-app border border-border-subtle hover:border-brand-accent/50 text-xs font-bold text-brand-primary dark:text-brand-accent flex items-center gap-1 shrink-0 transition-colors"
            >
              <span>History</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-border-subtle flex-1">
            {loading ? (
              <div className="p-8 space-y-3">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-16 rounded-xl bg-bg-app animate-pulse border border-border-subtle"
                  />
                ))}
              </div>
            ) : recentSubmissions.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-gray-400">
                <Send className="w-9 h-9 mx-auto text-gray-300 dark:text-gray-600" />
                <p className="text-sm font-bold text-text-primary">
                  No deliverables submitted yet
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xs mx-auto">
                  When you submit a deliverable for an assigned task, its review progress appears here.
                </p>
              </div>
            ) : (
              recentSubmissions.map((sub) => {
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
                    className="p-4 sm:p-5 hover:bg-border-subtle/20 transition-colors cursor-pointer space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono font-bold text-gray-400">
                            v{sub.version ?? 1}
                          </span>
                          <span className="text-[11px] font-semibold text-brand-primary dark:text-brand-accent truncate">
                            {info?.companyName || "—"}
                          </span>
                          {info && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${info.assetProfile.badgeClass}`}
                            >
                              {info.assetProfile.departmentName}
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-text-primary text-xs sm:text-sm truncate mt-0.5">
                          {safeString(parent?.title, "—")}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${statusMeta.pillClass}`}
                      >
                        {sub.isLatestForTask
                          ? statusMeta.submissionLabel
                          : sub.adminFeedback
                          ? "Revised"
                          : statusMeta.submissionLabel}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      {media.href ? (
                        <a
                          href={media.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-400 hover:underline truncate max-w-[55%]"
                        >
                          {media.isVideo ? (
                            <Video className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="truncate">{media.label}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                        </a>
                      ) : (
                        <span className="text-gray-400">{media.label}</span>
                      )}

                      <div
                        className="flex items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-mono text-gray-400">
                          {safeDateTime(sub.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openDetailsDrawer({
                              task: parent || null,
                              taskId: parent?.id || sub.taskId,
                              submission: sub,
                            })
                          }
                          className="min-h-[32px] px-2 py-1 rounded-lg text-xs font-semibold text-brand-primary dark:text-brand-accent hover:bg-brand-primary/10 inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>Details</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {sub.adminFeedback && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5 line-clamp-2">
                        <span className="font-bold">Admin Note: </span>
                        {sub.adminFeedback}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import {
  X,
  Calendar,
  Clock,
  MapPin,
  Film,
  Users,
  FileText,
  Check,
  Copy,
  CheckCircle2,
} from "lucide-react";
import { ScheduleVideo, UserResponseDto } from "@/types/api.types";
import {
  TIME_SLOT_CONFIG,
  formatCallSheetText,
  formatHumanDate,
  getStatusBadgeClasses,
  isUserConfirmedForShoot,
  normalizeScheduleStatus,
  normalizeTimeSlot,
  resolveCrewMembers,
} from "@/utils/scheduleHelpers";
import { safeNumber } from "@/utils/apiHelpers";
import { useToast } from "@/contexts/ToastContext";

interface CallSheetModalProps {
  shoot: ScheduleVideo | null;
  onClose: () => void;
  usersMap: Record<string, UserResponseDto>;
  currentUser?: UserResponseDto | null;
  onConfirmShoot?: (shoot: ScheduleVideo) => Promise<ScheduleVideo | null>;
}

export default function CallSheetModal({
  shoot,
  onClose,
  usersMap,
  currentUser,
  onConfirmShoot,
}: CallSheetModalProps) {
  const toast = useToast();
  const [isConfirming, setIsConfirming] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!shoot) return null;

  const slot = normalizeTimeSlot(shoot.timeSlot);
  const slotMeta = TIME_SLOT_CONFIG[slot];
  const status = normalizeScheduleStatus(shoot.status);
  const crew = resolveCrewMembers(shoot, usersMap);
  const userConfirmed = isUserConfirmedForShoot(shoot, currentUser);

  const handleConfirm = async () => {
    if (!onConfirmShoot || userConfirmed) return;
    setIsConfirming(true);
    try {
      await onConfirmShoot(shoot);
    } catch {
      toast.error("Unable to confirm shoot attendance. Please try again.");
    } finally {
      setIsConfirming(false);
    }
  };

  const handleCopyText = async () => {
    const text = formatCallSheetText(shoot, usersMap);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Call sheet copied for Telegram / WhatsApp");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Failed to copy call sheet text");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-xl bg-bg-surface border-0 sm:border sm:border-border-subtle sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-border-subtle bg-[#0B3B24] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#8CC63F] font-mono">
              Digital Call Sheet
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight truncate">
              {shoot.clientName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
            aria-label="Close call sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Status + Video Target Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${getStatusBadgeClasses(
                status
              )}`}
            >
              {status}
            </span>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0B3B24]/10 dark:bg-[#8CC63F]/15 text-[#0B3B24] dark:text-[#8CC63F] text-xs font-extrabold">
              <Film className="w-3.5 h-3.5" />
              <span>{safeNumber(shoot.videoCount, 1)} Video(s) Target</span>
            </div>
          </div>

          {/* Key Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="p-3.5 rounded-2xl bg-bg-app border border-border-subtle space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <Calendar className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>Shoot Date</span>
              </div>
              <p className="text-sm font-extrabold text-text-primary">
                {formatHumanDate(shoot.date)}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-bg-app border border-border-subtle space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <Clock className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>Exact Time (LT)</span>
              </div>
              <p className="text-sm font-extrabold text-text-primary font-mono">
                {shoot.exactTime || slotMeta.rangeLabel}{" "}
                <span className="text-xs font-sans font-semibold text-gray-500 dark:text-gray-400">
                  ({slot})
                </span>
              </p>
            </div>

            <div className="sm:col-span-2 p-3.5 rounded-2xl bg-bg-app border border-border-subtle space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <MapPin className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>City &amp; Venue</span>
              </div>
              <p className="text-sm font-extrabold text-text-primary">
                {shoot.city} — {shoot.location}
              </p>
            </div>
          </div>

          {/* Assigned Crew */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
              <Users className="w-4 h-4 text-[#8CC63F]" />
              <span>Assigned Crew</span>
            </div>
            {crew.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {crew.map((member) => {
                  const memberConfirmed =
                    Array.isArray(shoot.confirmedBy) &&
                    shoot.confirmedBy.includes(member.id);
                  return (
                    <span
                      key={member.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-app border border-border-subtle text-xs font-bold text-text-primary"
                    >
                      <span>{member.name}</span>
                      {memberConfirmed && (
                        <Check className="w-3.5 h-3.5 text-[#8CC63F] stroke-[3]" />
                      )}
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400 italic">
                Crew assignments pending.
              </p>
            )}
          </div>

          {/* Production Notes */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
              <FileText className="w-4 h-4 text-[#8CC63F]" />
              <span>Production Notes</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-bg-app border border-border-subtle text-xs sm:text-sm text-text-primary leading-relaxed whitespace-pre-wrap">
              {shoot.notes && shoot.notes.trim()
                ? shoot.notes
                : "No additional production notes."}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-4 border-t border-border-subtle bg-bg-app/50 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleCopyText}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-border-subtle bg-bg-surface hover:border-[#8CC63F] text-text-primary text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#8CC63F]" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[#8CC63F]" />
                <span>Copy Call Sheet Text</span>
              </>
            )}
          </button>

          {onConfirmShoot && (
            <button
              type="button"
              disabled={isConfirming || userConfirmed}
              onClick={handleConfirm}
              className={`min-h-[44px] px-6 py-2.5 rounded-xl text-xs font-extrabold tracking-wide shadow-md transition-all flex items-center justify-center gap-2 ${
                userConfirmed
                  ? "bg-[#8CC63F]/20 border border-[#8CC63F] text-[#0B3B24] dark:text-[#8CC63F] cursor-default"
                  : "bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] cursor-pointer disabled:opacity-60"
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {userConfirmed
                  ? "Confirmed & Seen ✓"
                  : isConfirming
                  ? "Confirming..."
                  : "Confirm / Mark as Seen"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

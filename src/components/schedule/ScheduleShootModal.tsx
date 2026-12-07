"use client";

import { useState, useEffect, useMemo } from "react";
import {
  X,
  AlertTriangle,
  Calendar,
  Clock,
  MapPin,
  Film,
  Users,
  Check,
  Trash2,
  Building2,
  FileText,
  Save,
} from "lucide-react";
import {
  Company,
  CreateScheduleVideoDto,
  ScheduleCity,
  ScheduleCrewMember,
  ScheduleStatus,
  ScheduleTimeSlot,
  ScheduleVideo,
  UpdateScheduleVideoDto,
  UserResponseDto,
} from "@/types/api.types";
import {
  SCHEDULE_CITIES,
  SCHEDULE_STATUSES,
  TIME_SLOT_CONFIG,
  dateKeyToIso,
  findModalCrewConflicts,
  normalizeScheduleStatus,
  normalizeTimeSlot,
  resolveCrewMembers,
  toDateKey,
} from "@/utils/scheduleHelpers";
import { extractErrorMessage, safeNumber } from "@/utils/apiHelpers";

interface ScheduleShootModalProps {
  isOpen: boolean;
  onClose: () => void;
  shootToEdit?: ScheduleVideo | null;
  prefillDateKey?: string;
  prefillSlot?: ScheduleTimeSlot;
  companies: Company[];
  users: UserResponseDto[];
  usersMap: Record<string, UserResponseDto>;
  allSchedules: ScheduleVideo[];
  onCreate: (dto: CreateScheduleVideoDto) => Promise<ScheduleVideo>;
  onUpdate: (
    id: string | number,
    dto: UpdateScheduleVideoDto
  ) => Promise<ScheduleVideo>;
  onDelete?: (id: string | number) => Promise<void>;
}

export default function ScheduleShootModal({
  isOpen,
  onClose,
  shootToEdit,
  prefillDateKey,
  prefillSlot,
  companies,
  users,
  usersMap,
  allSchedules,
  onCreate,
  onUpdate,
  onDelete,
}: ScheduleShootModalProps) {
  const isEditing = !!shootToEdit;

  const [clientName, setClientName] = useState("");
  const [videoCount, setVideoCount] = useState<number>(3);
  const [dateKey, setDateKey] = useState("");
  const [timeSlot, setTimeSlot] = useState<ScheduleTimeSlot>("Morning");
  const [exactTime, setExactTime] = useState("2:30 LT");
  const [city, setCity] = useState<ScheduleCity | string>("Addis Ababa");
  const [location, setLocation] = useState("");
  const [selectedCrewIds, setSelectedCrewIds] = useState<string[]>([]);
  const [status, setStatus] = useState<ScheduleStatus>("Scheduled");
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setConfirmDelete(false);

    if (shootToEdit) {
      setClientName(shootToEdit.clientName || "");
      setVideoCount(Math.max(1, safeNumber(shootToEdit.videoCount, 1)));
      setDateKey(toDateKey(shootToEdit.date) || toDateKey(new Date()));
      const slot = normalizeTimeSlot(shootToEdit.timeSlot);
      setTimeSlot(slot);
      setExactTime(shootToEdit.exactTime || "");
      setCity(shootToEdit.city || "Addis Ababa");
      setLocation(shootToEdit.location || "");
      const resolved = resolveCrewMembers(shootToEdit, usersMap);
      setSelectedCrewIds(resolved.map((m) => m.id));
      setStatus(normalizeScheduleStatus(shootToEdit.status));
      setNotes(shootToEdit.notes || "");
    } else {
      const defaultCompany = companies[0]?.companyName || "";
      setClientName(defaultCompany);
      setVideoCount(4);
      setDateKey(prefillDateKey || toDateKey(new Date()));
      const slot = prefillSlot || "Morning";
      setTimeSlot(slot);
      setExactTime(slot === "Morning" ? "2:30 LT" : "7:30 LT");
      setCity("Addis Ababa");
      setLocation("");
      setSelectedCrewIds([]);
      setStatus("Scheduled");
      setNotes("");
    }
  }, [isOpen, shootToEdit, prefillDateKey, prefillSlot, companies, usersMap]);

  // Live crew overlap detection
  const liveConflicts = useMemo(
    () =>
      findModalCrewConflicts(
        dateKey,
        timeSlot,
        selectedCrewIds,
        shootToEdit?.id,
        allSchedules,
        usersMap
      ),
    [dateKey, timeSlot, selectedCrewIds, shootToEdit?.id, allSchedules, usersMap]
  );

  const toggleCrewMember = (userId: string) => {
    setSelectedCrewIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!clientName.trim()) {
      setErrorMessage("Please select a client company.");
      return;
    }
    if (!dateKey) {
      setErrorMessage("Please select a shoot date.");
      return;
    }
    if (!exactTime.trim()) {
      setErrorMessage("Please specify the exact start time (LT).");
      return;
    }
    if (!location.trim()) {
      setErrorMessage("Please enter the shoot location or venue.");
      return;
    }

    const assignedCrew: ScheduleCrewMember[] = selectedCrewIds
      .map((id) => usersMap[id])
      .filter((u): u is UserResponseDto => !!u)
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
      }));

    const timeSlotString = `${timeSlot} (${TIME_SLOT_CONFIG[timeSlot].rangeLabel})`;

    const payload: CreateScheduleVideoDto = {
      clientName: clientName.trim(),
      videoCount: Math.max(1, Number(videoCount) || 1),
      date: dateKeyToIso(dateKey),
      timeSlot: timeSlotString,
      exactTime: exactTime.trim(),
      city,
      location: location.trim(),
      status,
      notes: notes.trim() || undefined,
      assignedCrew,
      assignedCrewIds: selectedCrewIds,
      crew: assignedCrew,
      crewIds: selectedCrewIds,
      userIds: selectedCrewIds,
    };

    setIsSubmitting(true);
    try {
      if (isEditing && shootToEdit) {
        await onUpdate(shootToEdit.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (err) {
      setErrorMessage(extractErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!shootToEdit || !onDelete) return;
    setIsDeleting(true);
    try {
      await onDelete(shootToEdit.id);
      onClose();
    } catch (err) {
      setErrorMessage(extractErrorMessage(err));
    } finally {
      setIsDeleting(false);
    }
  };

  if (!isOpen) return null;

  const companyNames = Array.from(
    new Set([
      ...companies.map((c) => c.companyName).filter(Boolean),
      ...(clientName ? [clientName] : []),
    ])
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-2xl bg-bg-surface border-0 sm:border sm:border-border-subtle sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-border-subtle flex items-center justify-between gap-3 bg-bg-app/50 shrink-0">
          <div>
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-widest text-[#8CC63F] font-mono">
              {isEditing ? "Edit Production Shoot" : "Schedule New Shoot"}
            </span>
            <h2 className="text-lg font-extrabold text-text-primary tracking-tight">
              {isEditing ? shootToEdit?.clientName : "Production Shoot Details"}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl border border-border-subtle bg-bg-surface hover:bg-border-subtle/50 flex items-center justify-center text-gray-500 hover:text-text-primary transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5"
        >
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Live Crew Overlap Alert */}
          {liveConflicts.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-300 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Live Crew Schedule Overlap Detected</span>
              </div>
              <ul className="text-xs space-y-1 pl-6 list-disc">
                {liveConflicts.map((c, idx) => (
                  <li key={`${c.crewId}-${idx}`}>
                    <strong>{c.crewName}</strong> is already booked in this{" "}
                    {timeSlot} slot for <strong>{c.conflictingClient}</strong> (
                    {c.exactTime}).
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Client Company + Video Count */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                <Building2 className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>Client Company *</span>
              </label>
              {companyNames.length > 0 ? (
                <select
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary font-medium focus:outline-none focus:border-[#8CC63F]"
                >
                  <option value="" disabled>
                    Select a client company...
                  </option>
                  {companyNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Enter client company name"
                  required
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary font-medium focus:outline-none focus:border-[#8CC63F]"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                <Film className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>Video Count *</span>
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={videoCount}
                onChange={(e) => setVideoCount(Math.max(1, Number(e.target.value)))}
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary font-bold font-mono focus:outline-none focus:border-[#8CC63F]"
              />
            </div>
          </div>

          {/* Date + Time Slot + Exact Time (LT) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                <Calendar className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>Shoot Date *</span>
              </label>
              <input
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary font-medium focus:outline-none focus:border-[#8CC63F]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-text-primary">
                Time Slot *
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-bg-app border border-border-subtle min-h-[44px]">
                {(["Morning", "Afternoon"] as ScheduleTimeSlot[]).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setTimeSlot(slot)}
                    className={`min-h-[36px] rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      timeSlot === slot
                        ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                        : "text-gray-500 hover:text-text-primary"
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                <Clock className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>Exact Time (LT) *</span>
              </label>
              <input
                type="text"
                value={exactTime}
                onChange={(e) => setExactTime(e.target.value)}
                placeholder="e.g. 2:30 LT"
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary font-mono font-semibold focus:outline-none focus:border-[#8CC63F]"
              />
            </div>
          </div>

          {/* City + Location / Venue */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-text-primary">
                City *
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-bg-app border border-border-subtle min-h-[44px]">
                {SCHEDULE_CITIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCity(c)}
                    className={`min-h-[36px] rounded-lg text-[11px] font-bold transition-all cursor-pointer px-2 truncate ${
                      city === c
                        ? "bg-[#0B3B24] text-[#8CC63F] shadow-xs"
                        : "text-gray-500 hover:text-text-primary"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                <MapPin className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>Location / Venue *</span>
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Bole Medhanialem, Building 4"
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary font-medium focus:outline-none focus:border-[#8CC63F]"
              />
            </div>
          </div>

          {/* Assigned Crew Multi-Select Chips */}
          <div className="space-y-2">
            <label className="flex items-center justify-between text-xs font-bold text-text-primary">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>Assigned Crew</span>
              </span>
              <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                {selectedCrewIds.length} selected
              </span>
            </label>

            {users.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400 italic py-2">
                No staff members loaded from directory.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 p-3 rounded-2xl bg-bg-app border border-border-subtle max-h-40 overflow-y-auto">
                {users.map((u) => {
                  const selected = selectedCrewIds.includes(u.id);
                  const hasConflict = liveConflicts.some(
                    (c) => c.crewId === u.id
                  );

                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleCrewMember(u.id)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        hasConflict
                          ? "bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300"
                          : selected
                          ? "bg-[#0B3B24] border-[#8CC63F] text-[#8CC63F] shadow-xs"
                          : "bg-bg-surface border-border-subtle text-text-primary hover:border-[#8CC63F]/60"
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      <span>{u.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Shoot Status + Production Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-text-primary">
                Shoot Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ScheduleStatus)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary font-semibold focus:outline-none focus:border-[#8CC63F]"
              >
                {SCHEDULE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-text-primary">
                <FileText className="w-3.5 h-3.5 text-[#8CC63F]" />
                <span>Production Notes</span>
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Call time reminders, shot priorities, or client notes..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-bg-app border border-border-subtle text-sm text-text-primary font-medium focus:outline-none focus:border-[#8CC63F] resize-none"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-border-subtle flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {isEditing && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleDelete}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isDeleting ? "Deleting..." : "Confirm Delete"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-border-subtle text-xs font-bold text-gray-500 hover:text-text-primary cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Shoot</span>
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-border-subtle bg-bg-app hover:bg-border-subtle/50 text-text-primary text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] text-xs font-extrabold tracking-wide shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? "Saving..."
                    : isEditing
                    ? "Update Shoot"
                    : "Schedule Shoot"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

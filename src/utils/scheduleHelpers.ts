import {
  ScheduleCrewMember,
  ScheduleStatus,
  ScheduleTimeSlot,
  ScheduleVideo,
  UserResponseDto,
} from "@/types/api.types";
import { safeNumber, safeString } from "@/utils/apiHelpers";

export const SCHEDULE_CITIES = ["Dire Dawa", "Addis Ababa"] as const;

export const SCHEDULE_STATUSES: ScheduleStatus[] = [
  "Scheduled",
  "Confirmed",
  "Shot / Raw Uploaded",
  "Rescheduled",
];

export const TIME_SLOT_CONFIG: Record<
  ScheduleTimeSlot,
  { label: string; rangeLabel: string; shortBadge: string }
> = {
  Morning: {
    label: "Morning",
    rangeLabel: "2:00 – 6:00 LT",
    shortBadge: "AM",
  },
  Afternoon: {
    label: "Afternoon",
    rangeLabel: "After 6:00 LT",
    shortBadge: "PM",
  },
};

/**
 * Normalizes any backend timeSlot string into "Morning" or "Afternoon".
 */
export function normalizeTimeSlot(timeSlot?: string): ScheduleTimeSlot {
  const val = safeString(timeSlot).toLowerCase();
  if (val.includes("afternoon") || val.includes("pm") || val.includes("evening")) {
    return "Afternoon";
  }
  return "Morning";
}

/**
 * Normalizes a schedule status string to one of the standard portal statuses.
 */
export function normalizeScheduleStatus(status?: string): ScheduleStatus {
  const val = safeString(status).trim().toLowerCase();
  if (val === "confirmed") return "Confirmed";
  if (val.includes("shot") || val.includes("raw") || val.includes("uploaded")) {
    return "Shot / Raw Uploaded";
  }
  if (val.includes("resched")) return "Rescheduled";
  return "Scheduled";
}

/**
 * Extracts a stable YYYY-MM-DD key from an ISO string or Date without timezone drift.
 */
export function toDateKey(input: string | Date): string {
  if (input instanceof Date) {
    const y = input.getFullYear();
    const m = String(input.getMonth() + 1).padStart(2, "0");
    const d = String(input.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const str = safeString(input).trim();
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return "";
  return toDateKey(parsed);
}

/**
 * Converts a YYYY-MM-DD date key to an ISO 8601 UTC midnight string for the backend.
 */
export function dateKeyToIso(dateKey: string): string {
  if (!dateKey) return new Date().toISOString();
  if (dateKey.includes("T")) return dateKey;
  return `${dateKey}T00:00:00.000Z`;
}

/**
 * Returns Monday (index 0) through Sunday (index 6) for the week containing anchorDate.
 */
export function getWeekDays(anchorDate: Date): Date[] {
  const d = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate()
  );
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);

  return Array.from({ length: 7 }, (_, i) => {
    const item = new Date(d);
    item.setDate(d.getDate() + i);
    return item;
  });
}

/**
 * Returns a 7-column (Monday-Sunday) calendar grid covering the month of anchorDate.
 */
export function getMonthGridDays(anchorDate: Date): Date[] {
  const firstOfMonth = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    1
  );
  const lastOfMonth = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth() + 1,
    0
  );

  const firstDay = firstOfMonth.getDay();
  const startOffset = firstDay === 0 ? -6 : 1 - firstDay;
  const gridStart = new Date(firstOfMonth);
  gridStart.setDate(firstOfMonth.getDate() + startOffset);

  const lastDay = lastOfMonth.getDay();
  const endOffset = lastDay === 0 ? 0 : 7 - lastDay;
  const gridEnd = new Date(lastOfMonth);
  gridEnd.setDate(lastOfMonth.getDate() + endOffset);

  const days: Date[] = [];
  const cursor = new Date(gridStart);
  while (cursor <= gridEnd) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export function formatWeekRangeHeading(weekDays: Date[]): string {
  if (weekDays.length === 0) return "";
  const start = weekDays[0];
  const end = weekDays[weekDays.length - 1];
  const sameMonth = start.getMonth() === end.getMonth();
  const sameYear = start.getFullYear() === end.getFullYear();

  const startStr = start.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const endStr = end.toLocaleDateString("en-US", {
    month: sameMonth ? undefined : "short",
    day: "numeric",
    year: "numeric",
  });

  if (!sameYear) {
    return `${start.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    })} – ${endStr}`;
  }
  return `${startStr} – ${endStr}`;
}

export function formatMonthHeading(anchorDate: Date): string {
  return anchorDate.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function formatHumanDate(dateStr: string): string {
  const key = toDateKey(dateStr);
  if (!key) return "—";
  const [y, m, d] = key.split("-").map(Number);
  const local = new Date(y, (m || 1) - 1, d || 1);
  return local.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function extractMemberFromRecord(
  raw: Record<string, unknown>,
  usersMap: Record<string, UserResponseDto>
): ScheduleCrewMember | null {
  const nestedUser =
    raw.user && typeof raw.user === "object"
      ? (raw.user as Record<string, unknown>)
      : undefined;

  const rawId = safeString(
    raw.id ?? raw.userId ?? raw.user_id ?? nestedUser?.id ?? nestedUser?.userId
  ).trim();
  const rawEmail = safeString(raw.email ?? nestedUser?.email).trim();
  const rawName = safeString(
    raw.name ??
      raw.fullName ??
      raw.username ??
      nestedUser?.name ??
      nestedUser?.fullName
  ).trim();

  const mapped = rawId ? usersMap[rawId] : undefined;
  const id = rawId || mapped?.id || rawEmail || rawName;
  const name = rawName || mapped?.name || rawEmail || "Crew Member";
  const email = rawEmail || mapped?.email;
  const role = safeString(raw.role ?? nestedUser?.role ?? mapped?.role).trim();

  if (!id && !name) return null;
  return { id, name, email: email || undefined, role: role || undefined };
}

/**
 * Resolves assigned crew members from a shoot record across all possible backend field shapes.
 */
export function resolveCrewMembers(
  shoot: ScheduleVideo,
  usersMap: Record<string, UserResponseDto>
): ScheduleCrewMember[] {
  const result: ScheduleCrewMember[] = [];
  const seen = new Set<string>();

  const addMember = (member: ScheduleCrewMember | null) => {
    if (!member) return;
    const key = (member.id || member.email || member.name).toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(member);
  };

  const objectArrays = [
    shoot.assignedCrew,
    shoot.crew,
    shoot.users,
    (shoot as unknown as Record<string, unknown>).staff,
    (shoot as unknown as Record<string, unknown>).assignments,
  ];

  for (const arr of objectArrays) {
    if (!Array.isArray(arr)) continue;
    for (const entry of arr) {
      if (typeof entry === "string") {
        const trimmed = entry.trim();
        if (!trimmed) continue;
        const mapped = usersMap[trimmed];
        addMember(
          mapped
            ? {
                id: mapped.id,
                name: mapped.name,
                email: mapped.email,
                role: mapped.role,
              }
            : { id: trimmed, name: trimmed }
        );
      } else if (entry && typeof entry === "object") {
        addMember(
          extractMemberFromRecord(entry as Record<string, unknown>, usersMap)
        );
      }
    }
  }

  const idArrays = [
    shoot.assignedCrewIds,
    shoot.crewIds,
    shoot.userIds,
    shoot.assignedUserIds,
    (shoot as unknown as Record<string, unknown>).staffIds,
  ];

  for (const arr of idArrays) {
    if (!Array.isArray(arr)) continue;
    for (const rawId of arr) {
      const id = safeString(rawId).trim();
      if (!id) continue;
      const mapped = usersMap[id];
      addMember(
        mapped
          ? {
              id: mapped.id,
              name: mapped.name,
              email: mapped.email,
              role: mapped.role,
            }
          : { id, name: id }
      );
    }
  }

  return result;
}

function getAllConfirmedIdentifiers(shoot: ScheduleVideo): string[] {
  const pools = [
    shoot.confirmedBy,
    shoot.confirmedUserIds,
    shoot.confirmedCrewIds,
  ];
  const ids: string[] = [];
  for (const pool of pools) {
    if (Array.isArray(pool)) {
      for (const item of pool) {
        const val = safeString(item).trim();
        if (val) ids.push(val);
      }
    }
  }
  return ids;
}

/**
 * Checks whether at least one crew member (or status) confirms the shoot.
 */
export function isShootCrewConfirmed(shoot: ScheduleVideo): boolean {
  if (shoot.crewConfirmed === true) return true;
  if (getAllConfirmedIdentifiers(shoot).length > 0) {
    return true;
  }
  const st = normalizeScheduleStatus(shoot.status);
  return st === "Confirmed" || st === "Shot / Raw Uploaded";
}

function getUserIdentifiers(user: UserResponseDto | null | undefined): Set<string> {
  const ids = new Set<string>();
  if (!user) return ids;
  const extended = user as unknown as Record<string, unknown>;
  const candidates = [
    user.id,
    user.email,
    user.name,
    safeString(extended.fullName),
    safeString(extended.username),
  ];
  for (const c of candidates) {
    const trimmed = safeString(c).trim().toLowerCase();
    if (trimmed) ids.add(trimmed);
  }
  const email = safeString(user.email).trim().toLowerCase();
  if (email.includes("@")) {
    const localPart = email.split("@")[0]?.trim();
    if (localPart) ids.add(localPart);
  }
  return ids;
}

/**
 * Checks whether the currently logged-in user has confirmed/seen this shoot.
 */
export function isUserConfirmedForShoot(
  shoot: ScheduleVideo,
  user: UserResponseDto | null | undefined
): boolean {
  const userIds = getUserIdentifiers(user);
  if (userIds.size === 0) return false;

  const confirmedList = getAllConfirmedIdentifiers(shoot);
  if (confirmedList.some((id) => userIds.has(id.toLowerCase()))) {
    return true;
  }
  return shoot.crewConfirmed === true && isUserAssignedToShoot(shoot, user);
}

/**
 * Checks whether a user is assigned to the given shoot across all identifier formats.
 */
export function isUserAssignedToShoot(
  shoot: ScheduleVideo,
  user: UserResponseDto | null | undefined
): boolean {
  const userIds = getUserIdentifiers(user);
  if (userIds.size === 0) return false;

  const crew = resolveCrewMembers(shoot, {});
  return crew.some((m) => {
    const memberCandidates = [m.id, m.email, m.name];
    return memberCandidates.some((c) => {
      const val = safeString(c).trim().toLowerCase();
      return val ? userIds.has(val) : false;
    });
  });
}

export interface CrewOverlapSummary {
  totalOverlaps: number;
  conflictingShootIds: Set<string>;
}

/**
 * Counts double-booked crew members in the same Date + TimeSlot across a list of shoots.
 */
export function detectCrewOverlaps(
  shoots: ScheduleVideo[],
  usersMap: Record<string, UserResponseDto>
): CrewOverlapSummary {
  const bucketMap = new Map<string, ScheduleVideo[]>();
  for (const shoot of shoots) {
    const dateKey = toDateKey(shoot.date);
    if (!dateKey) continue;
    const slot = normalizeTimeSlot(shoot.timeSlot);
    const key = `${dateKey}|${slot}`;
    const existing = bucketMap.get(key) || [];
    existing.push(shoot);
    bucketMap.set(key, existing);
  }

  let totalOverlaps = 0;
  const conflictingShootIds = new Set<string>();

  for (const [, bucketShoots] of bucketMap.entries()) {
    if (bucketShoots.length < 2) continue;
    const crewCounts = new Map<string, string[]>();
    for (const shoot of bucketShoots) {
      const crew = resolveCrewMembers(shoot, usersMap);
      for (const member of crew) {
        const crewKey = member.id || member.name.toLowerCase();
        const shootIds = crewCounts.get(crewKey) || [];
        shootIds.push(String(shoot.id));
        crewCounts.set(crewKey, shootIds);
      }
    }
    for (const [, shootIds] of crewCounts.entries()) {
      if (shootIds.length > 1) {
        totalOverlaps += 1;
        shootIds.forEach((id) => conflictingShootIds.add(id));
      }
    }
  }

  return { totalOverlaps, conflictingShootIds };
}

export interface ModalCrewConflict {
  crewId: string;
  crewName: string;
  conflictingClient: string;
  exactTime: string;
}

/**
 * Live conflict detection inside the Schedule / Edit Shoot modal.
 */
export function findModalCrewConflicts(
  dateKey: string,
  slot: ScheduleTimeSlot,
  selectedCrewIds: string[],
  editingShootId: string | number | undefined,
  allSchedules: ScheduleVideo[],
  usersMap: Record<string, UserResponseDto>
): ModalCrewConflict[] {
  if (!dateKey || selectedCrewIds.length === 0) return [];

  const conflicts: ModalCrewConflict[] = [];
  const sameSlotShoots = allSchedules.filter((s) => {
    if (editingShootId !== undefined && String(s.id) === String(editingShootId)) {
      return false;
    }
    return (
      toDateKey(s.date) === dateKey && normalizeTimeSlot(s.timeSlot) === slot
    );
  });

  for (const shoot of sameSlotShoots) {
    const assigned = resolveCrewMembers(shoot, usersMap);
    for (const crewId of selectedCrewIds) {
      const match = assigned.find((m) => m.id === crewId);
      if (match) {
        conflicts.push({
          crewId,
          crewName: match.name || usersMap[crewId]?.name || "Crew Member",
          conflictingClient: shoot.clientName,
          exactTime: shoot.exactTime || TIME_SLOT_CONFIG[slot].rangeLabel,
        });
      }
    }
  }

  return conflicts;
}

export function getStatusBadgeClasses(status?: string): string {
  const normalized = normalizeScheduleStatus(status);
  switch (normalized) {
    case "Confirmed":
      return "bg-[#8CC63F]/15 text-[#0B3B24] dark:text-[#8CC63F] border-[#8CC63F]/40";
    case "Shot / Raw Uploaded":
      return "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30";
    case "Rescheduled":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30";
    default:
      return "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-400/30";
  }
}

/**
 * Formats a clean plain-text Call Sheet summary for Telegram/WhatsApp sharing.
 * Strictly excludes gear and script lines.
 */
export function formatCallSheetText(
  shoot: ScheduleVideo,
  usersMap: Record<string, UserResponseDto>
): string {
  const crew = resolveCrewMembers(shoot, usersMap);
  const crewList =
    crew.length > 0 ? crew.map((c) => c.name).join(", ") : "TBD";
  const slot = normalizeTimeSlot(shoot.timeSlot);
  const status = normalizeScheduleStatus(shoot.status);

  const lines = [
    `🎬 NANA CREATIVE — CALL SHEET`,
    `Client: ${shoot.clientName}`,
    `Date: ${formatHumanDate(shoot.date)}`,
    `Slot: ${slot} (${TIME_SLOT_CONFIG[slot].rangeLabel})`,
    `Exact Time (LT): ${shoot.exactTime || "TBD"}`,
    `City: ${shoot.city}`,
    `Venue / Location: ${shoot.location}`,
    `Video Target: ${safeNumber(shoot.videoCount, 1)} video(s)`,
    `Status: ${status}`,
    `Assigned Crew: ${crewList}`,
  ];

  if (shoot.notes && shoot.notes.trim()) {
    lines.push(`Production Notes: ${shoot.notes.trim()}`);
  }

  return lines.join("\n");
}

import {
  Company,
  ServiceDepartment,
  ServiceTier,
  SUBMISSION_DELIVERABLE_TYPES,
  Task,
  TASK_STATUS_VALUES,
  TaskSubmission,
  USER_ROLE_VALUES,
  UserResponseDto,
} from "@/types/api.types";
import {
  pickMonetaryAmount,
  safeDate,
  safeNumber,
  safeString,
} from "@/utils/apiHelpers";
import {
  getServiceAssetProfile,
  ServiceAssetProfile,
} from "@/utils/serviceAssetHelpers";
import { resolveLockedRateEtb } from "@/utils/pricing";

export interface ResolvedTaskDetails {
  companyName: string;
  serviceName: string;
  serviceCode: string;
  tierName: string;
  assigneeName: string;
  assigneeEmail: string;
  rateEtb: number;
  deadlineDisplay: string;
  postingDisplay: string;
  isOverdue: boolean;
  metadataEntries: Array<{ label: string; value: string }>;
  company?: Company;
  service?: ServiceDepartment;
  tier?: ServiceTier;
  assignee?: UserResponseDto;
  assetProfile: ServiceAssetProfile;
}

export interface SubmissionWithTask extends TaskSubmission {
  parentTask?: Task;
  isLatestForTask?: boolean;
}

export interface TaskStatusMeta {
  label: string;
  submissionLabel: string;
  pillClass: string;
  dotClass: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const LEGACY_PLACEHOLDERS = new Set([
  "client account",
  "assigned creator",
  "unassigned",
  "creative service",
  "production service",
  "standard deliverable",
  "client",
  "creator",
  "system administrator",
  "admin user",
  "workspace user",
  "workspace creator",
  "workspace member",
  "team member",
  "approved deliverable",
]);

export function looksLikeInternalId(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return UUID_REGEX.test(trimmed) || /^c[a-z0-9]{20,}$/i.test(trimmed);
}

export function isCleanDisplayName(value?: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (looksLikeInternalId(trimmed)) return false;
  if (LEGACY_PLACEHOLDERS.has(trimmed.toLowerCase())) return false;
  return true;
}

export interface DeliverableEtbLookups {
  tiersMap?: Record<string, ServiceTier>;
  servicesMap?: Record<string, ServiceDepartment>;
  companiesMap?: Record<string, Company>;
  payrollTasksMap?: Record<string, Record<string, unknown>>;
  payrollSubmissionsMap?: Record<string, Record<string, unknown>>;
  submission?: Partial<TaskSubmission> | null;
  payrollItem?: Record<string, unknown> | null;
}

export function resolveTierRateEtb(
  tier?: Partial<ServiceTier> | null
): number {
  return resolveLockedRateEtb(tier ? { tier } : null);
}

export function resolveServiceRateEtb(
  service?: Partial<ServiceDepartment> | null,
  tierId?: string
): number {
  return resolveLockedRateEtb(
    service ? { service, tierId } : null
  );
}

export function resolveDeliverableEtb(
  item?: Partial<Task> | Partial<TaskSubmission> | null,
  lookupMaps: DeliverableEtbLookups = {}
): number {
  return resolveLockedRateEtb(item, lookupMaps);
}

export function resolveTaskRateEtb(
  task?: Partial<Task> | null,
  tiersMap: Record<string, ServiceTier> = {},
  servicesMap: Record<string, ServiceDepartment> = {},
  payrollTasksMap?: DeliverableEtbLookups["payrollTasksMap"],
  submission?: Partial<TaskSubmission> | null,
  companiesMap: Record<string, Company> = {}
): number {
  return resolveLockedRateEtb(task, {
    tiersMap,
    servicesMap,
    companiesMap,
    payrollTasksMap,
    submission,
  });
}

const DEFAULT_BACKEND_ORIGIN = "https://nana-backend-2jvy.onrender.com";

export function sanitizeHttpUrl(raw?: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

const SAFE_DATA_URI_PREFIXES = [
  "data:application/pdf",
  "data:application/msword",
  "data:application/vnd.openxmlformats-officedocument",
  "data:image/png",
  "data:image/jpeg",
  "data:image/webp",
  "data:text/plain",
];

export function resolveSubmissionUrl(raw?: unknown): string | null {
  const direct = sanitizeHttpUrl(raw);
  if (direct) return direct;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("blob:") ||
    lower.startsWith("vbscript:")
  ) {
    return null;
  }
  if (lower.startsWith("data:")) {
    return SAFE_DATA_URI_PREFIXES.some((prefix) => lower.startsWith(prefix))
      ? trimmed
      : null;
  }
  if (trimmed.startsWith("/api/")) return trimmed;
  if (trimmed.startsWith("/")) {
    const backendBase = (
      process.env.NEXT_PUBLIC_API_URL?.trim() || DEFAULT_BACKEND_ORIGIN
    ).replace(/\/+$/, "");
    return `${backendBase}${trimmed}`;
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$|\?|#)/i.test(trimmed)) {
    return sanitizeHttpUrl(`https://${trimmed}`);
  }
  return null;
}

function normalizeUploadPathSegments(rawPath: string): string {
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    decoded = rawPath.replace(/%2F/gi, "/");
  }
  return decoded
    .split("/")
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && s !== "." && s !== "..")
    .map((s) => encodeURIComponent(s))
    .join("/");
}

function isBackendOrLocalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith("/")) return true;
  const backendBase = (
    process.env.NEXT_PUBLIC_API_URL?.trim() || DEFAULT_BACKEND_ORIGIN
  ).replace(/\/+$/, "");
  return (
    trimmed.startsWith(backendBase) ||
    trimmed.includes("nana-backend-2jvy.onrender.com")
  );
}

function normalizeAnyUploadUrl(url: string): string {
  const trimmed = url.trim();
  if (!isBackendOrLocalUrl(trimmed)) {
    return trimmed;
  }

  const apiUploadsIdx = trimmed.indexOf("/api/uploads/");
  if (apiUploadsIdx !== -1) {
    const prefix = trimmed.slice(0, apiUploadsIdx);
    const rest = trimmed.slice(apiUploadsIdx + "/api/uploads/".length);
    const [pathPart, queryPart] = rest.split("?");
    const normalized = normalizeUploadPathSegments(pathPart);
    if (normalized) {
      return `${prefix}/api/uploads/${normalized}${queryPart ? `?${queryPart}` : ""}`;
    }
  }
  const uploadsIdx = trimmed.indexOf("/uploads/");
  if (uploadsIdx !== -1 && !trimmed.includes("/api/uploads/")) {
    const prefix = trimmed.slice(0, uploadsIdx);
    const rest = trimmed.slice(uploadsIdx + "/uploads/".length);
    const [pathPart, queryPart] = rest.split("?");
    const normalized = normalizeUploadPathSegments(pathPart);
    if (normalized) {
      return `${prefix}/uploads/${normalized}${queryPart ? `?${queryPart}` : ""}`;
    }
  }
  return trimmed;
}

function dataUriToBlob(dataUri: string): Blob {
  const commaIdx = dataUri.indexOf(",");
  if (commaIdx === -1) {
    throw new Error("Invalid data URI");
  }
  const header = dataUri.slice(0, commaIdx);
  const payload = dataUri.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;]+)/i.exec(header);
  const mime = mimeMatch?.[1] || "application/pdf";
  const isBase64 = /;base64/i.test(header);
  const bytes = isBase64
    ? Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
    : new TextEncoder().encode(decodeURIComponent(payload));
  return new Blob([bytes], { type: mime });
}

function getAuthHeaders(): Record<string, string> | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const token = window.localStorage.getItem("nana_auth_token");
    return token ? { Authorization: `Bearer ${token}` } : undefined;
  } catch {
    return undefined;
  }
}

export class DeliverableFetchError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "DeliverableFetchError";
    this.status = status;
  }
}

export async function fetchDeliverableBlob(
  fileUrl: string,
  inline = false
): Promise<Blob> {
  const normalized = normalizeAnyUploadUrl(fileUrl);
  if (normalized.toLowerCase().startsWith("data:")) {
    return dataUriToBlob(normalized);
  }

  const internalOrBackend = isBackendOrLocalUrl(normalized);
  let fetchUrl = normalized;
  if (
    internalOrBackend &&
    inline &&
    fetchUrl.includes("/api/uploads/") &&
    !fetchUrl.includes("disposition=")
  ) {
    fetchUrl += (fetchUrl.includes("?") ? "&" : "?") + "disposition=inline";
  }

  let res: Response | null = null;
  try {
    res = await fetch(fetchUrl, {
      headers: internalOrBackend ? getAuthHeaders() : undefined,
    });
  } catch {
    // If direct backend /uploads/ fetch hit CORS, retry through same-origin /api/uploads/ proxy
    if (
      internalOrBackend &&
      fetchUrl.includes("/uploads/") &&
      !fetchUrl.includes("/api/uploads/")
    ) {
      const idx = fetchUrl.indexOf("/uploads/");
      const proxyPath = `/api/uploads/${fetchUrl.slice(idx + "/uploads/".length)}`;
      res = await fetch(
        inline && !proxyPath.includes("disposition=")
          ? `${proxyPath}${proxyPath.includes("?") ? "&" : "?"}disposition=inline`
          : proxyPath,
        { headers: getAuthHeaders() }
      );
    } else {
      throw new DeliverableFetchError(
        "This file could not be retrieved from storage. Please ask the creator to re-upload the deliverable."
      );
    }
  }

  if (!res.ok) {
    throw new DeliverableFetchError(
      "This file could not be retrieved from storage. Please ask the creator to re-upload the deliverable.",
      res.status
    );
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  if (contentType.includes("application/json")) {
    throw new DeliverableFetchError(
      "This file could not be retrieved from storage. Please ask the creator to re-upload the deliverable.",
      res.status
    );
  }

  return res.blob();
}

export function resolveDeliverableUrl(rawUrl?: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  return resolveSubmissionUrl(normalizeAnyUploadUrl(rawUrl));
}

/**
 * Opens a deliverable file (PDF/document) in a new browser tab.
 * Handles data: URIs, /api/uploads/ proxies (with auth), and direct https:// URLs.
 */
export async function openDeliverablePdf(
  fileUrl: string,
  originalName?: string
): Promise<void> {
  if (typeof window === "undefined" || !fileUrl) return;
  const trimmed = normalizeAnyUploadUrl(fileUrl);

  if (trimmed.toLowerCase().startsWith("data:") || trimmed.startsWith("/api/uploads/")) {
    const blob = await fetchDeliverableBlob(trimmed, true);
    const blobUrl = URL.createObjectURL(blob);
    const win = window.open(blobUrl, "_blank", "noopener,noreferrer");
    if (!win && originalName) {
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = originalName;
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    return;
  }

  window.open(trimmed, "_blank", "noopener,noreferrer");
}

/**
 * Downloads a deliverable file as a Blob, verifying response.ok and non-JSON content
 * so error JSON is never saved as a broken .pdf file.
 */
export async function downloadDeliverableFile(
  fileUrl: string,
  originalName?: string
): Promise<void> {
  if (typeof window === "undefined" || !fileUrl) return;
  const blob = await fetchDeliverableBlob(fileUrl, false);
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = originalName?.trim() || "deliverable.pdf";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

export function deriveFilenameFromUrl(
  rawUrl: string,
  fallback = "deliverable-document"
): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const segments = parsed.pathname.split("/").filter(Boolean);
    const last = segments[segments.length - 1];
    if (last) {
      const decoded = decodeURIComponent(last).trim();
      if (decoded && decoded.length <= 120) {
        return decoded;
      }
    }
  } catch {
    // ignore invalid URL
  }
  return fallback;
}

export function detectMediaKind(
  urlOrName?: string | null
): "video" | "pdf" | "image" | "doc" | "link" {
  const lower = safeString(urlOrName).toLowerCase();
  if (
    lower.includes("youtu.be") ||
    lower.includes("youtube.com") ||
    lower.includes("vimeo.com") ||
    lower.includes("loom.com") ||
    lower.includes("frame.io") ||
    /\.(mp4|mov|webm|mkv)(\?|$|#)/.test(lower)
  ) {
    return "video";
  }
  if (/\.pdf(\?|$|#)/.test(lower)) return "pdf";
  if (/\.(png|jpe?g|webp|gif|svg|avif)(\?|$|#)/.test(lower)) return "image";
  if (/\.(docx?|xlsx?|pptx?|csv|txt|zip)(\?|$|#)/.test(lower)) return "doc";
  return "link";
}

function formatMetadataLabel(rawKey: string): string {
  return rawKey
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function parseDeadlineDate(task: Task): Date | null {
  const rawDue =
    (task as Task & { dueDate?: string }).dueDate || task.deadline;
  if (rawDue) {
    const parsed = new Date(rawDue);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  if (task.postingDate) {
    const datePart = String(task.postingDate).slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      // Creator deadline is 1 day prior to postingDate
      return new Date(year, month, day - 1, 23, 59, 59);
    }
    const parsedPost = new Date(task.postingDate);
    if (!Number.isNaN(parsedPost.getTime())) {
      parsedPost.setDate(parsedPost.getDate() - 1);
      return parsedPost;
    }
  }
  return null;
}

export function getTaskDueDateKey(task: Task): string {
  const rawDue =
    (task as Task & { dueDate?: string }).dueDate || task.deadline;
  if (rawDue) {
    const str = safeString(rawDue).trim();
    const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, "0");
      const d = String(parsed.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }
  const derived = parseDeadlineDate(task);
  if (!derived) return "";
  const y = derived.getFullYear();
  const m = String(derived.getMonth() + 1).padStart(2, "0");
  const d = String(derived.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function resolveTaskDetails(
  task: Task,
  companiesMap: Record<string, Company> = {},
  servicesMap: Record<string, ServiceDepartment> = {},
  tiersMap: Record<string, ServiceTier> = {},
  usersMap: Record<string, UserResponseDto> = {},
  payrollTasksMap?: DeliverableEtbLookups["payrollTasksMap"],
  submission?: Partial<TaskSubmission> | null
): ResolvedTaskDetails {
  const company =
    task.company || (task.companyId ? companiesMap[task.companyId] : undefined);
  const service =
    task.service || (task.serviceId ? servicesMap[task.serviceId] : undefined);
  const tier =
    task.tier || (task.tierId ? tiersMap[task.tierId] : undefined);
  const assigneeId = task.assignedToId || task.userId || task.assignedTo?.id;
  const assignee =
    task.assignedTo ||
    task.user ||
    (assigneeId ? usersMap[assigneeId] : undefined);

  const rawCompanyName = safeString(company?.companyName).trim();
  const rawServiceName = safeString(service?.name).trim();
  const rawTierName = safeString(tier?.name).trim();
  const rawAssigneeName = safeString(assignee?.name).trim();
  const rawAssigneeEmail = safeString(assignee?.email).trim();

  const companyName = isCleanDisplayName(rawCompanyName)
    ? rawCompanyName
    : "—";
  const serviceName = isCleanDisplayName(rawServiceName)
    ? rawServiceName
    : "—";
  const tierName = isCleanDisplayName(rawTierName) ? rawTierName : "—";
  const assigneeName = isCleanDisplayName(rawAssigneeName)
    ? rawAssigneeName
    : rawAssigneeEmail || "—";
  const assigneeEmail = rawAssigneeEmail;

  const rateEtb = resolveTaskRateEtb(
    task,
    tiersMap,
    servicesMap,
    payrollTasksMap,
    submission,
    companiesMap
  );
  const assetProfile = getServiceAssetProfile(
    service,
    serviceName !== "—" ? serviceName : undefined
  );

  const deadlineDate = parseDeadlineDate(task);
  const deadlineDisplay = deadlineDate
    ? deadlineDate.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : task.postingDate
    ? safeDate(task.postingDate)
    : "—";

  const postingDateFormatted = task.postingDate ? safeDate(task.postingDate) : "—";
  const postingDisplay =
    postingDateFormatted !== "—" && task.postingTime
      ? `${postingDateFormatted} • ${task.postingTime}`
      : postingDateFormatted;

  const isOverdue = Boolean(
    deadlineDate &&
      task.status !== "APPROVED" &&
      task.status !== "SUBMITTED" &&
      deadlineDate.getTime() < Date.now()
  );

  const metadataEntries: Array<{ label: string; value: string }> = [];
  if (task.metadata && typeof task.metadata === "object") {
    for (const [key, val] of Object.entries(task.metadata)) {
      if (val === null || val === undefined || val === "") continue;
      if (typeof val === "object") continue;
      const strVal = String(val).trim();
      if (!strVal || looksLikeInternalId(strVal)) continue;
      const formattedKey = formatMetadataLabel(key);
      if (key.toLowerCase().includes("sec") && /^\d+$/.test(strVal)) {
        metadataEntries.push({
          label: formattedKey.replace(/\s*Sec$/i, ""),
          value: `${strVal}s`,
        });
      } else {
        metadataEntries.push({ label: formattedKey, value: strVal });
      }
    }
  }

  return {
    companyName,
    serviceName,
    serviceCode: safeString(service?.code).trim().toUpperCase(),
    tierName,
    assigneeName,
    assigneeEmail,
    rateEtb,
    deadlineDisplay,
    postingDisplay,
    isOverdue,
    metadataEntries,
    company,
    service,
    tier,
    assignee,
    assetProfile,
  };
}

export function formatEnumLabel(rawValue?: string | null): string {
  const cleaned = safeString(rawValue).trim();
  if (!cleaned) return "—";
  return cleaned
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getTaskStatusMeta(status?: string | null): TaskStatusMeta {
  const normalized = safeString(status, "PENDING").toUpperCase();
  switch (normalized) {
    case "APPROVED":
      return {
        label: "Approved",
        submissionLabel: "Approved",
        pillClass:
          "bg-[#0B3B24] text-[#8CC63F] border border-[#8CC63F]/30 shadow-sm",
        dotClass: "bg-[#8CC63F]",
      };
    case "SUBMITTED":
      return {
        label: "Submitted",
        submissionLabel: "Awaiting Review",
        pillClass:
          "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20",
        dotClass: "bg-blue-500",
      };
    case "REVISION":
      return {
        label: "Revision Needed",
        submissionLabel: "Revision Cycle",
        pillClass:
          "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25",
        dotClass: "bg-amber-500",
      };
    case "PENDING":
      return {
        label: "In Progress",
        submissionLabel: "In Progress",
        pillClass:
          "bg-bg-app border border-border-subtle text-gray-600 dark:text-gray-300",
        dotClass: "bg-gray-400",
      };
    default: {
      const dynamicLabel = formatEnumLabel(normalized);
      return {
        label: dynamicLabel,
        submissionLabel: dynamicLabel,
        pillClass:
          "bg-bg-app border border-border-subtle text-gray-600 dark:text-gray-300",
        dotClass: "bg-gray-400",
      };
    }
  }
}

export function getDynamicTaskStatusOptions(
  observedStatuses: Array<string | null | undefined> = []
): Array<{ value: string; label: string }> {
  const values = new Set<string>(TASK_STATUS_VALUES);
  observedStatuses.forEach((status) => {
    const normalized = safeString(status).trim().toUpperCase();
    if (normalized) values.add(normalized);
  });
  return Array.from(values).map((value) => ({
    value,
    label: getTaskStatusMeta(value).label,
  }));
}

export function getDynamicUserRoleOptions(
  observedRoles: Array<string | null | undefined> = []
): Array<{ value: string; label: string }> {
  const values = new Set<string>(USER_ROLE_VALUES);
  observedRoles.forEach((role) => {
    const normalized = safeString(role).trim().toUpperCase();
    if (normalized) values.add(normalized);
  });
  return Array.from(values).map((value) => ({
    value,
    label: formatEnumLabel(value),
  }));
}

export function getDynamicDeliverableTypeOptions(
  observedTypes: Array<string | null | undefined> = []
): Array<{ value: string; label: string }> {
  const values = new Set<string>(SUBMISSION_DELIVERABLE_TYPES);
  observedTypes.forEach((type) => {
    const normalized = safeString(type).trim().toUpperCase();
    if (normalized) values.add(normalized);
  });
  return Array.from(values).map((value) => ({
    value,
    label:
      value === "VIDEO_LINK"
        ? "Deliverable Links"
        : value === "DOCUMENT_FILE"
        ? "Files & Documents"
        : formatEnumLabel(value),
  }));
}

export function sortSubmissionsNewestFirst(
  submissions: TaskSubmission[]
): TaskSubmission[] {
  return [...submissions].sort((a, b) => {
    const versionDiff = safeNumber(b?.version, 0) - safeNumber(a?.version, 0);
    if (versionDiff !== 0) return versionDiff;
    const timeA = new Date(a?.createdAt || 0).getTime() || 0;
    const timeB = new Date(b?.createdAt || 0).getTime() || 0;
    return timeB - timeA;
  });
}

export function getLatestRevisionFeedback(
  submissions: TaskSubmission[]
): { feedback: string; version?: number; createdAt?: string } | null {
  const sorted = sortSubmissionsNewestFirst(submissions);
  for (const sub of sorted) {
    if (typeof sub?.adminFeedback === "string" && sub.adminFeedback.trim()) {
      return {
        feedback: sub.adminFeedback.trim(),
        version: sub.version,
        createdAt: sub.createdAt,
      };
    }
  }
  return null;
}

export interface ResolvedSubmissionAsset {
  videoUrl: string | null;
  fileUrl: string | null;
  videoHref: string | null;
  fileHref: string | null;
  href: string | null;
  isVideo: boolean;
  isFile: boolean;
  originalName: string;
  label: string;
  downloadName: string;
  actionLabel: string;
}

export function resolveSubmissionFileUrl(
  sub: TaskSubmission
): string | null {
  const rawRecord = sub as TaskSubmission & {
    documentUrl?: string;
    attachmentUrl?: string;
    downloadUrl?: string;
    filePath?: string;
    file_url?: string;
    original_name?: string;
    fileName?: string;
    file?: { url?: string; name?: string; originalName?: string } | null;
  };

  const explicitName = safeString(
    sub.originalName ||
      rawRecord.fileName ||
      rawRecord.file?.name ||
      rawRecord.file?.originalName ||
      rawRecord.original_name
  ).trim();

  const rawFileUrl =
    sub.fileUrl ||
    rawRecord.documentUrl ||
    rawRecord.attachmentUrl ||
    rawRecord.file?.url ||
    rawRecord.file_url ||
    rawRecord.downloadUrl ||
    rawRecord.filePath;

  const resolvedDirect = resolveSubmissionUrl(
    typeof rawFileUrl === "string" ? normalizeAnyUploadUrl(rawFileUrl) : rawFileUrl
  );
  if (resolvedDirect) return resolvedDirect;

  const rawKey = safeString(sub.fileKey).trim();
  if (!rawKey) return null;

  if (rawKey.startsWith("http://") || rawKey.startsWith("https://")) {
    return sanitizeHttpUrl(normalizeAnyUploadUrl(rawKey));
  }
  if (rawKey.startsWith("/")) {
    return resolveSubmissionUrl(normalizeAnyUploadUrl(rawKey));
  }

  const encodedSegments = normalizeUploadPathSegments(rawKey);
  if (!encodedSegments) return null;

  return `/api/uploads/${encodedSegments}${
    explicitName ? `?name=${encodeURIComponent(explicitName)}` : ""
  }`;
}

export function resolveSubmissionAsset(
  sub: TaskSubmission,
  assetProfile?: ServiceAssetProfile
): ResolvedSubmissionAsset {
  const rawRecord = sub as TaskSubmission & {
    type?: string;
    documentUrl?: string;
    attachmentUrl?: string;
    downloadUrl?: string;
    filePath?: string;
    file_url?: string;
    linkUrl?: string;
    deliverableUrl?: string;
    video_url?: string;
    link_url?: string;
    original_name?: string;
    fileName?: string;
    file?: { url?: string; name?: string; originalName?: string } | null;
  };

  const explicitName = safeString(
    sub.originalName ||
      rawRecord.fileName ||
      rawRecord.file?.name ||
      rawRecord.file?.originalName ||
      rawRecord.original_name
  ).trim();

  const typeUpper = safeString(sub.deliverableType || rawRecord.type)
    .trim()
    .toUpperCase();

  const fileHref = resolveSubmissionFileUrl(sub);

  const videoHref = resolveSubmissionUrl(
    sub.videoUrl ||
      rawRecord.linkUrl ||
      sub.url ||
      rawRecord.deliverableUrl ||
      rawRecord.video_url ||
      rawRecord.link_url
  );

  const isFile =
    Boolean(fileHref) ||
    (!videoHref &&
      (typeUpper === "DOCUMENT_FILE" ||
        Boolean(safeString(sub.fileKey).trim()) ||
        Boolean(explicitName)));
  const isVideo =
    !isFile && (Boolean(videoHref) || typeUpper === "VIDEO_LINK");
  const href = isFile ? fileHref || videoHref : videoHref || fileHref;

  const downloadName = isFile
    ? explicitName ||
      (href
        ? deriveFilenameFromUrl(
            href,
            assetProfile?.deliverableFileBadge || "deliverable-file"
          )
        : "deliverable-file")
    : "";

  const originalName = explicitName || downloadName || "deliverable-file";

  const label = isFile
    ? originalName || assetProfile?.deliverableFileBadge || "Deliverable File"
    : isVideo
    ? assetProfile?.deliverableLinkBadge || "Watch / Open Video"
    : "Notes only";
  const actionLabel = isFile ? "Download File" : "Open Deliverable Video";

  return {
    videoUrl: videoHref,
    fileUrl: fileHref,
    videoHref,
    fileHref,
    href,
    isVideo,
    isFile,
    originalName,
    label,
    downloadName,
    actionLabel,
  };
}

export function getSubmissionMedia(
  sub: TaskSubmission,
  assetProfile?: ServiceAssetProfile
): ResolvedSubmissionAsset {
  return resolveSubmissionAsset(sub, assetProfile);
}

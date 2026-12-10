import { TaskSubmission } from "@/types/api.types";
import { safeString } from "@/utils/apiHelpers";

/**
 * Shared multipart FormData builder matching the proven Companies upload pattern.
 * Leaves Content-Type unset so apiClient/browser injects the multipart boundary.
 */
export function buildMultipartFormData(
  fileField: string,
  file: File | Blob,
  fields?: Record<string, string | undefined>
): FormData {
  const formData = new FormData();
  formData.append(fileField, file);
  if (fields) {
    for (const [key, value] of Object.entries(fields)) {
      if (typeof value === "string" && value.trim()) {
        formData.append(key, value.trim());
      }
    }
  }
  return formData;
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

const DEFAULT_BACKEND_ORIGIN = "https://nana-backend-2jvy.onrender.com";

function getBackendOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_API_URL?.trim() || DEFAULT_BACKEND_ORIGIN
  ).replace(/\/+$/, "");
}

function getStorageBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_STORAGE_URL?.trim() ||
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() ||
    process.env.NEXT_PUBLIC_FILES_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
}

function isStorageObjectKey(pathOrKey: string): boolean {
  const cleaned = pathOrKey.replace(/^\/+/, "").toLowerCase();
  return (
    cleaned.startsWith("companies/") ||
    cleaned.startsWith("tasks/") ||
    cleaned.startsWith("submissions/") ||
    cleaned.startsWith("uploads/")
  );
}

/**
 * Detects legacy/polluted URLs where the frontend or DB prepended the NestJS API origin
 * onto a storage object key (e.g. https://nana-backend-2jvy.onrender.com/companies/...),
 * which hits CompaniesController and returns 404.
 */
export function extractLegacyStorageKey(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (!/^[a-z]+:/i.test(trimmed)) {
    const cleaned = trimmed.replace(/^\/+/, "");
    return isStorageObjectKey(cleaned) ? cleaned : null;
  }

  try {
    const parsed = new URL(trimmed);
    const backendHost = new URL(getBackendOrigin()).host;
    if (parsed.host === backendHost) {
      const cleaned = parsed.pathname.replace(/^\/+/, "");
      if (isStorageObjectKey(cleaned)) {
        return cleaned;
      }
    }
  } catch {
    // ignore invalid URL
  }

  return null;
}

/**
 * Resolves a hosted document URL directly (matching Video URL's resolveSubmissionUrl pattern)
 * without prepending NEXT_PUBLIC_API_URL onto storage keys like companies/... or tasks/...
 */
export function resolveDirectDocumentUrl(rawUrl?: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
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

  // Never route a storage object key (companies/..., tasks/...) or a polluted
  // backend-origin storage URL through the NestJS API origin.
  const legacyKey = extractLegacyStorageKey(trimmed);
  if (legacyKey) {
    const storageBase = getStorageBaseUrl();
    return storageBase ? `${storageBase}/${legacyKey}` : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return trimmed;
    }
  } catch {
    // not a valid absolute URL
  }

  if (trimmed.startsWith("/api/")) return trimmed;

  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$|\?|#)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return null;
}

/**
 * Resolves the viewable document URL from a TaskSubmission record.
 */
export function resolveSubmissionDocumentHref(
  sub: TaskSubmission
): string | null {
  const rawRecord = sub as TaskSubmission & {
    type?: string;
    signedUrl?: string;
    signed_url?: string;
    publicUrl?: string;
    public_url?: string;
    documentUrl?: string;
    attachmentUrl?: string;
    downloadUrl?: string;
    filePath?: string;
    file_url?: string;
    deliverableUrl?: string;
    file?: {
      url?: string;
      fileUrl?: string;
      signedUrl?: string;
      downloadUrl?: string;
      name?: string;
      originalName?: string;
    } | null;
  };

  const typeUpper = safeString(sub.deliverableType || rawRecord.type)
    .trim()
    .toUpperCase();

  const urlLooksLikeDoc = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|zip|png|jpe?g|webp)(\?|$|#)/i.test(
    safeString(sub.url).trim()
  );

  const candidates = [
    sub.fileUrl,
    rawRecord.signedUrl,
    rawRecord.signed_url,
    rawRecord.downloadUrl,
    rawRecord.documentUrl,
    rawRecord.attachmentUrl,
    rawRecord.publicUrl,
    rawRecord.public_url,
    rawRecord.file?.fileUrl,
    rawRecord.file?.url,
    rawRecord.file?.signedUrl,
    rawRecord.file?.downloadUrl,
    rawRecord.file_url,
    rawRecord.filePath,
    rawRecord.deliverableUrl,
    typeUpper === "DOCUMENT_FILE" || urlLooksLikeDoc ? sub.url : undefined,
  ];

  for (const candidate of candidates) {
    const resolved = resolveDirectDocumentUrl(candidate);
    if (resolved) return resolved;
  }

  const rawKey = safeString(sub.fileKey).trim();
  if (rawKey) {
    return resolveDirectDocumentUrl(rawKey);
  }

  return null;
}

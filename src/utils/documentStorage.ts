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

function isBrokenLegacyUploadPath(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return (
    lower.startsWith("/api/uploads/") ||
    lower.includes("/api/uploads/") ||
    lower.includes("nana-backend-2jvy.onrender.com/uploads/") ||
    lower.startsWith("/uploads/")
  );
}

/**
 * Resolves a hosted document URL directly (matching Companies' `company.documentUrl` pattern)
 * without mangling signed query params or rewriting to broken /uploads/ paths.
 */
export function resolveDirectDocumentUrl(rawUrl?: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || isBrokenLegacyUploadPath(trimmed)) return null;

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

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return trimmed;
    }
  } catch {
    // not a valid absolute URL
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
    publicUrl?: string;
    documentUrl?: string;
    attachmentUrl?: string;
    downloadUrl?: string;
    filePath?: string;
    file_url?: string;
    file?: { url?: string; name?: string; originalName?: string } | null;
  };

  const typeUpper = safeString(sub.deliverableType || rawRecord.type)
    .trim()
    .toUpperCase();

  const candidates = [
    rawRecord.signedUrl,
    rawRecord.publicUrl,
    sub.fileUrl,
    rawRecord.documentUrl,
    rawRecord.attachmentUrl,
    rawRecord.downloadUrl,
    rawRecord.file?.url,
    rawRecord.file_url,
    rawRecord.filePath,
    typeUpper === "DOCUMENT_FILE" ? sub.url : undefined,
  ];

  for (const candidate of candidates) {
    const resolved = resolveDirectDocumentUrl(candidate);
    if (resolved) return resolved;
  }

  const rawKey = safeString(sub.fileKey).trim();
  if (rawKey && /^https?:\/\//i.test(rawKey)) {
    return resolveDirectDocumentUrl(rawKey);
  }

  return null;
}

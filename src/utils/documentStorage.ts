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

/**
 * Resolves a hosted document URL directly (matching Video URL's resolveSubmissionUrl pattern)
 * without mangling signed query params or rewriting valid http/https URLs.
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

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return trimmed;
    }
  } catch {
    // not a valid absolute URL
  }

  if (trimmed.startsWith("/api/")) return trimmed;
  const backendBase = (
    process.env.NEXT_PUBLIC_API_URL?.trim() || DEFAULT_BACKEND_ORIGIN
  ).replace(/\/+$/, "");

  if (trimmed.startsWith("/")) {
    return `${backendBase}${trimmed}`;
  }

  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$|\?|#)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  if (trimmed.includes("/") && !/^[a-z]+:/i.test(trimmed)) {
    return `${backendBase}/${trimmed.replace(/^\/+/, "")}`;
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
    deliverableUrl?: string;
    file?: {
      url?: string;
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
    rawRecord.downloadUrl,
    rawRecord.documentUrl,
    rawRecord.attachmentUrl,
    rawRecord.publicUrl,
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
  if (rawKey && (/^https?:\/\//i.test(rawKey) || rawKey.includes("/"))) {
    return resolveDirectDocumentUrl(rawKey);
  }

  return null;
}

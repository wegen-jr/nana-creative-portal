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
 * Extracts a bare relative storage object key (e.g. companies/..., tasks/...)
 * when no http:// or https:// scheme is present.
 */
export function extractLegacyStorageKey(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (!/^[a-z]+:/i.test(trimmed)) {
    const cleaned = trimmed.replace(/^\/+/, "");
    return isStorageObjectKey(cleaned) ? cleaned : null;
  }

  return null;
}

/**
 * Infers the public storage base URL from registered company documentUrl records
 * when the backend returns a bare fileKey (e.g. companies/...) without fileUrl
 * and NEXT_PUBLIC_STORAGE_URL is not configured.
 */
export function inferStorageBaseFromCompanies(
  companiesMap?: Record<string, { documentUrl?: string | null }>
): string | null {
  if (!companiesMap) return null;
  let signedCandidate: string | null = null;

  for (const company of Object.values(companiesMap)) {
    const docUrl = typeof company?.documentUrl === "string"
      ? company.documentUrl.trim()
      : "";
    if (!docUrl) continue;
    try {
      const parsed = new URL(docUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
      const idx = parsed.pathname.indexOf("/companies/");
      if (idx !== -1) {
        const prefix = parsed.pathname.slice(0, idx);
        const base = `${parsed.origin}${prefix}`;
        if (!parsed.search) {
          return base;
        }
        if (!signedCandidate) {
          signedCandidate = base;
        }
      }
    } catch {
      // ignore invalid URLs
    }
  }

  return signedCandidate;
}

/**
 * Resolves a hosted document URL directly without blocking valid http/https URLs
 * and without prepending NEXT_PUBLIC_API_URL onto bare storage keys.
 */
export function resolveDirectDocumentUrl(
  rawUrl?: unknown,
  fallbackStorageBase?: string | null
): string | null {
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

  const bareKey = extractLegacyStorageKey(trimmed);
  if (bareKey) {
    const storageBase = (
      getStorageBaseUrl() ||
      (fallbackStorageBase ? fallbackStorageBase.trim().replace(/\/+$/, "") : "")
    );
    return storageBase ? `${storageBase}/${bareKey}` : null;
  }

  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$|\?|#)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return null;
}

/**
 * Resolves the viewable document URL from a raw TaskSubmission record,
 * checking all possible backend URL field names.
 */
export function resolveSubmissionDocumentHref(
  sub: TaskSubmission,
  fallbackStorageBase?: string | null
): string | null {
  const rawRecord = sub as TaskSubmission & {
    type?: string;
    file_url?: string;
    documentUrl?: string;
    document_url?: string;
    signedUrl?: string;
    signed_url?: string;
    downloadUrl?: string;
    download_url?: string;
    assetUrl?: string;
    asset_url?: string;
    mediaUrl?: string;
    media_url?: string;
    attachmentUrl?: string;
    attachment_url?: string;
    publicUrl?: string;
    public_url?: string;
    deliverableUrls?: string | string[];
    deliverableUrl?: string;
    deliverable_url?: string;
    filePath?: string;
    file_path?: string;
    file?: {
      url?: string;
      fileUrl?: string;
      signedUrl?: string;
      downloadUrl?: string;
      documentUrl?: string;
      name?: string;
      originalName?: string;
    } | null;
  };

  const typeUpper = safeString(sub.deliverableType || rawRecord.type)
    .trim()
    .toUpperCase();

  const urlLooksLikeDoc = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|zip|png|jpe?g|webp|gif|svg)(\?|$|#)/i.test(
    safeString(sub.url).trim()
  );

  const deliverableUrlsCandidate = Array.isArray(rawRecord.deliverableUrls)
    ? rawRecord.deliverableUrls.find(
        (u) => typeof u === "string" && u.trim().length > 0
      )
    : rawRecord.deliverableUrls;

  const candidates = [
    sub.fileUrl,
    deliverableUrlsCandidate,
    rawRecord.file_url,
    rawRecord.documentUrl,
    rawRecord.document_url,
    rawRecord.signedUrl,
    rawRecord.signed_url,
    rawRecord.downloadUrl,
    rawRecord.download_url,
    rawRecord.assetUrl,
    rawRecord.asset_url,
    rawRecord.mediaUrl,
    rawRecord.media_url,
    rawRecord.attachmentUrl,
    rawRecord.attachment_url,
    rawRecord.publicUrl,
    rawRecord.public_url,
    rawRecord.deliverableUrl,
    rawRecord.deliverable_url,
    rawRecord.filePath,
    rawRecord.file_path,
    rawRecord.file?.fileUrl,
    rawRecord.file?.url,
    rawRecord.file?.signedUrl,
    rawRecord.file?.downloadUrl,
    rawRecord.file?.documentUrl,
    typeUpper === "DOCUMENT_FILE" || urlLooksLikeDoc || !sub.videoUrl
      ? sub.url
      : undefined,
  ];

  for (const candidate of candidates) {
    const resolved = resolveDirectDocumentUrl(candidate, fallbackStorageBase);
    if (resolved) return resolved;
  }

  const rawKey = safeString(sub.fileKey).trim();
  if (rawKey) {
    return resolveDirectDocumentUrl(rawKey, fallbackStorageBase);
  }

  return null;
}

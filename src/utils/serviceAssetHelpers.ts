import { DeliverableType, ServiceDepartment } from "@/types/api.types";
import { safeString } from "@/utils/apiHelpers";

const SERVICE_BADGE_TONES = [
  "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25",
  "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
  "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/25",
  "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25",
  "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25",
  "bg-brand-primary/10 text-brand-primary dark:text-brand-accent border border-brand-accent/25",
] as const;

export interface ServiceAssetProfile {
  departmentName: string;
  departmentCode: string;
  departmentCategory: string;
  departmentDescription: string;
  hasDepartment: boolean;
  badgeClass: string;
  defaultDeliverableMode: DeliverableType;
  sourceAssetLabel: string;
  sourceAssetActionLabel: string;
  sourceAssetPlaceholder: string;
  sourceAssetHelper: string;
  briefPlaceholder: string;
  linkOptionLabel: string;
  fileOptionLabel: string;
  linkInputLabel: string;
  linkInputPlaceholder: string;
  fileInputLabel: string;
  fileInputPlaceholder: string;
  fileNamePlaceholder: string;
  notesLabel: string;
  notesPlaceholder: string;
  deliverableLinkBadge: string;
  deliverableFileBadge: string;
  notesOnlyLabel: string;
  emptyDeliverableHint: string;
}

function resolveBadgeClassFromService(seed: string): string {
  const cleaned = seed.trim();
  if (!cleaned || cleaned === "—") {
    return SERVICE_BADGE_TONES[SERVICE_BADGE_TONES.length - 1];
  }
  let hash = 0;
  for (let i = 0; i < cleaned.length; i += 1) {
    hash = (hash * 31 + cleaned.charCodeAt(i)) >>> 0;
  }
  return SERVICE_BADGE_TONES[hash % SERVICE_BADGE_TONES.length];
}

/**
 * Builds contextual deliverable UI metadata purely from the live Service record
 * returned by GET /services (name, code, category/department, description, deliverableType)
 * without any hardcoded service-name conditionals.
 */
export function getServiceAssetProfile(
  service?: Partial<ServiceDepartment> | null,
  serviceNameFallback?: string
): ServiceAssetProfile {
  const rawName = safeString(service?.name).trim();
  const fallbackName = safeString(serviceNameFallback).trim();
  const departmentName = rawName || (fallbackName && fallbackName !== "—" ? fallbackName : "") || "—";
  const hasDepartment = departmentName !== "—";

  const departmentCode = safeString(service?.code).trim().toUpperCase();
  const departmentCategory = safeString(
    service?.category || service?.department || service?.departmentName
  ).trim();
  const departmentDescription = safeString(service?.description).trim();

  const apiDeliverableType = safeString(service?.deliverableType).trim().toUpperCase();
  const combinedText = `${departmentCode} ${departmentCategory} ${departmentName}`.toLowerCase();
  const looksLikeContentCreation =
    /(content|script|copy|writing|blog|doc|design|graphic|strategy|social)/.test(
      combinedText
    ) && !/(video|edit|motion|reel|shoot)/.test(combinedText);

  const defaultDeliverableMode: DeliverableType =
    apiDeliverableType === "DOCUMENT_FILE"
      ? "DOCUMENT_FILE"
      : apiDeliverableType === "VIDEO_LINK"
      ? "VIDEO_LINK"
      : looksLikeContentCreation
      ? "DOCUMENT_FILE"
      : "VIDEO_LINK";

  const isFileWorkflow = defaultDeliverableMode === "DOCUMENT_FILE";
  const contextLabel = hasDepartment ? departmentName : "Deliverable";
  const codeSlug = departmentCode
    ? departmentCode.toLowerCase().replace(/[^a-z0-9_-]+/g, "-")
    : hasDepartment
    ? departmentName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
    : "deliverable";

  const badgeClass = resolveBadgeClassFromService(
    departmentCode || departmentCategory || departmentName
  );

  const sourceAssetHelper = isFileWorkflow
    ? "Optional hosted brief or reference document URL (Google Drive, Notion, PDF). Assigned creator submits a downloadable file."
    : departmentDescription ||
      (hasDepartment
        ? departmentCategory
          ? `${departmentCategory} — raw footage or source folder URL for ${departmentName}.`
          : `Raw footage or source folder URL for ${departmentName}.`
        : "Optional URL to raw footage or source materials.");

  const briefPlaceholder = departmentDescription
    ? `${contextLabel}: ${departmentDescription}`
    : hasDepartment
    ? `Enter instructions and deliverable specifications for ${departmentName}...`
    : "Enter deliverable instructions and specifications...";

  return {
    departmentName,
    departmentCode,
    departmentCategory,
    departmentDescription,
    hasDepartment,
    badgeClass,
    defaultDeliverableMode,
    sourceAssetLabel: isFileWorkflow
      ? "Reference Brief / Attachment URL (Optional)"
      : "Source Footage / Raw Assets URL",
    sourceAssetActionLabel: isFileWorkflow
      ? "Open Reference Brief"
      : "Open Source Footage",
    sourceAssetPlaceholder: isFileWorkflow
      ? "https://drive.google.com/file/... (optional reference)"
      : "https://drive.google.com/drive/folders/...",
    sourceAssetHelper,
    briefPlaceholder,
    linkOptionLabel: hasDepartment
      ? `${departmentName} Video Link`
      : "Video Link",
    fileOptionLabel: hasDepartment
      ? `${departmentName} File`
      : "Downloadable File",
    linkInputLabel: "Video Deliverable URL",
    linkInputPlaceholder: "https://youtu.be/... or https://drive.google.com/...",
    fileInputLabel: "Hosted Deliverable File URL",
    fileInputPlaceholder: "https://cdn.example.com/deliverables/final-script.pdf",
    fileNamePlaceholder: `${codeSlug || "deliverable"}-final.pdf`,
    notesLabel: hasDepartment
      ? `${departmentName} Delivery Notes`
      : "Delivery Notes",
    notesPlaceholder: hasDepartment
      ? `Add handover notes or context for ${departmentName}...`
      : "Add handover notes or delivery context...",
    deliverableLinkBadge: hasDepartment
      ? `${departmentName} Video Link`
      : "Video Link",
    deliverableFileBadge: hasDepartment
      ? `${departmentName} File`
      : "Deliverable File",
    notesOnlyLabel: hasDepartment
      ? `${departmentName} Notes`
      : "Delivery Notes",
    emptyDeliverableHint: isFileWorkflow
      ? `Upload or attach a downloadable file for ${contextLabel} above.`
      : `Submit a video deliverable link for ${contextLabel} above.`,
  };
}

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
  const defaultDeliverableMode: DeliverableType =
    apiDeliverableType === "DOCUMENT_FILE" ? "DOCUMENT_FILE" : "VIDEO_LINK";

  const contextLabel = hasDepartment ? departmentName : "Deliverable";
  const codeSlug = departmentCode
    ? departmentCode.toLowerCase().replace(/[^a-z0-9_-]+/g, "-")
    : hasDepartment
    ? departmentName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
    : "deliverable";

  const badgeClass = resolveBadgeClassFromService(
    departmentCode || departmentCategory || departmentName
  );

  const sourceAssetHelper =
    departmentDescription ||
    (hasDepartment
      ? departmentCategory
        ? `${departmentCategory} — source materials URL for ${departmentName}.`
        : `Source materials URL for ${departmentName}.`
      : "Optional URL to source files or brief materials.");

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
    sourceAssetLabel: hasDepartment
      ? `${departmentName} Source Materials URL`
      : "Source Materials URL",
    sourceAssetActionLabel: "Open Source Materials",
    sourceAssetPlaceholder: "https://...",
    sourceAssetHelper,
    briefPlaceholder,
    linkOptionLabel: hasDepartment
      ? `${departmentName} Link`
      : "Deliverable Link",
    fileOptionLabel: hasDepartment
      ? `${departmentName} File`
      : "Deliverable File",
    linkInputLabel: hasDepartment
      ? `${departmentName} Deliverable URL`
      : "Deliverable URL",
    linkInputPlaceholder: "https://...",
    fileInputLabel: hasDepartment
      ? `${departmentName} File URL`
      : "Deliverable File URL",
    fileInputPlaceholder: "https://...",
    fileNamePlaceholder: `${codeSlug || "deliverable"}-file`,
    notesLabel: hasDepartment
      ? `${departmentName} Delivery Notes`
      : "Delivery Notes",
    notesPlaceholder: hasDepartment
      ? `Add handover notes or context for ${departmentName}...`
      : "Add handover notes or delivery context...",
    deliverableLinkBadge: hasDepartment
      ? `${departmentName} Link`
      : "Deliverable Link",
    deliverableFileBadge: hasDepartment
      ? `${departmentName} File`
      : "Deliverable File",
    notesOnlyLabel: hasDepartment
      ? `${departmentName} Notes`
      : "Delivery Notes",
    emptyDeliverableHint: hasDepartment
      ? `Submit a deliverable link or file for ${departmentName} above.`
      : "Submit a deliverable link or file above.",
  };
}

import { ServiceDepartment } from "@/types/api.types";
import { safeString } from "@/utils/apiHelpers";

export type ServiceCategoryKey =
  | "VIDEO"
  | "MARKETING"
  | "DESIGN"
  | "STRATEGY"
  | "WEB"
  | "CUSTOM";

export interface ServiceAssetProfile {
  category: ServiceCategoryKey;
  departmentName: string;
  departmentCode: string;
  badgeClass: string;
  defaultDeliverableMode: "VIDEO_LINK" | "DOCUMENT_FILE";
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

export function getServiceAssetProfile(
  service?: Partial<ServiceDepartment> | null,
  serviceNameFallback?: string
): ServiceAssetProfile {
  const rawName = safeString(service?.name).trim();
  const fallbackName = safeString(serviceNameFallback).trim();
  const departmentName = rawName || fallbackName || "Creative Service";
  const departmentCode = safeString(service?.code).trim().toUpperCase();
  const fingerprint = `${departmentCode} ${departmentName}`.toLowerCase();

  if (
    /(video|edit|reel|motion|animat|film|shoot|tiktok|youtube|cinemat)/.test(
      fingerprint
    )
  ) {
    return {
      category: "VIDEO",
      departmentName,
      departmentCode,
      badgeClass:
        "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25",
      defaultDeliverableMode: "VIDEO_LINK",
      sourceAssetLabel: "Raw Footage & Project Media Folder",
      sourceAssetActionLabel: "Open Footage",
      sourceAssetPlaceholder:
        "https://drive.google.com/drive/folders/raw-footage",
      sourceAssetHelper:
        "Google Drive, Frame.io, or Dropbox folder with raw clips and audio stems.",
      briefPlaceholder:
        "e.g. Strong 3-second hook with Amharic captions, music pacing, and brand lower-thirds.",
      linkOptionLabel: "Video Cut / Reel Link",
      fileOptionLabel: "Script / Production File",
      linkInputLabel:
        "Video Cut / Reel Link (Frame.io, Google Drive, YouTube, Vimeo)",
      linkInputPlaceholder:
        "https://drive.google.com/file/d/final-reel-cut/view",
      fileInputLabel: "Exported Video Asset or Storyboard URL",
      fileInputPlaceholder:
        "https://cdn.example.com/uploads/final-storyboard.pdf",
      fileNamePlaceholder: "final-reel-cut-v1.mp4",
      notesLabel: "Edit & Cut Notes",
      notesPlaceholder:
        "Share cut details, caption timing, audio mix notes, or Frame.io timestamps...",
      deliverableLinkBadge: "Video Cut / Reel",
      deliverableFileBadge: "Production File",
      notesOnlyLabel: "Edit & Cut Summary",
      emptyDeliverableHint:
        "Submit a video cut link or exported production file above for review.",
    };
  }

  if (
    /(market|ads?|campaign|social|growth|seo|promo|media|smm|ppc)/.test(
      fingerprint
    )
  ) {
    return {
      category: "MARKETING",
      departmentName,
      departmentCode,
      badgeClass:
        "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
      defaultDeliverableMode: "DOCUMENT_FILE",
      sourceAssetLabel: "Campaign Assets & Brand Kit URL",
      sourceAssetActionLabel: "Open Brand Kit",
      sourceAssetPlaceholder:
        "https://drive.google.com/drive/folders/campaign-assets",
      sourceAssetHelper:
        "Product shots, brand kit, ad guidelines, and campaign targeting assets.",
      briefPlaceholder:
        "e.g. Meta & TikTok conversion campaign copy, creative variations, and CTA hooks.",
      linkOptionLabel: "Campaign Creative Link",
      fileOptionLabel: "Ad Copy & Media Package",
      linkInputLabel:
        "Campaign Creative / Ad Preview Link (Meta, TikTok, Canva, Figma)",
      linkInputPlaceholder: "https://www.canva.com/design/campaign-creative",
      fileInputLabel:
        "Ad Copy & Media Package URL (Creative Deck, Copy Doc, Carousel PDF)",
      fileInputPlaceholder:
        "https://drive.google.com/file/d/campaign-ad-copy-media.pdf",
      fileNamePlaceholder: "campaign-ad-copy-and-media.pdf",
      notesLabel: "Ad Copy & Campaign Notes",
      notesPlaceholder:
        "Include primary ad copy, CTA variants, audience notes, or UTM/posting remarks...",
      deliverableLinkBadge: "Campaign Creative",
      deliverableFileBadge: "Ad Copy & Media",
      notesOnlyLabel: "Campaign Copy & Notes",
      emptyDeliverableHint:
        "Submit your campaign creative link or ad copy & media package for review.",
    };
  }

  if (
    /(design|brand|graphic|ui|ux|logo|illustrat|art|print|visual)/.test(
      fingerprint
    )
  ) {
    return {
      category: "DESIGN",
      departmentName,
      departmentCode,
      badgeClass:
        "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/25",
      defaultDeliverableMode: "DOCUMENT_FILE",
      sourceAssetLabel: "Brand Guidelines & Design References URL",
      sourceAssetActionLabel: "Open References",
      sourceAssetPlaceholder:
        "https://drive.google.com/drive/folders/brand-guidelines",
      sourceAssetHelper:
        "Logo vectors, typography rules, moodboards, and reference assets.",
      briefPlaceholder:
        "e.g. High-contrast carousel graphics using brand palette (#0B3B24 & #8CC63F).",
      linkOptionLabel: "Design Prototype / Link",
      fileOptionLabel: "Design Artwork / Export",
      linkInputLabel: "Interactive Design / Figma / Canva Preview Link",
      linkInputPlaceholder: "https://www.figma.com/file/design-deliverable",
      fileInputLabel: "Exported Design Package URL (PDF, PNG, SVG, ZIP)",
      fileInputPlaceholder:
        "https://drive.google.com/file/d/brand-design-export.pdf",
      fileNamePlaceholder: "brand-visual-export.pdf",
      notesLabel: "Design Rationale & Export Notes",
      notesPlaceholder:
        "Share dimensions, font/color specs, or export format notes for the reviewer...",
      deliverableLinkBadge: "Design Preview",
      deliverableFileBadge: "Design Export",
      notesOnlyLabel: "Design Specification Notes",
      emptyDeliverableHint:
        "Submit a Figma/Canva preview link or exported artwork file above.",
    };
  }

  if (
    /(research|strateg|brief|script|copy|writ|audit|analy|plan|consult|content)/.test(
      fingerprint
    )
  ) {
    return {
      category: "STRATEGY",
      departmentName,
      departmentCode,
      badgeClass:
        "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25",
      defaultDeliverableMode: "DOCUMENT_FILE",
      sourceAssetLabel: "Reference Docs & Client Intake Materials",
      sourceAssetActionLabel: "Open References",
      sourceAssetPlaceholder:
        "https://drive.google.com/drive/folders/research-briefs",
      sourceAssetHelper:
        "Client intake questionnaires, prior research decks, or content calendars.",
      briefPlaceholder:
        "e.g. Audience positioning insights, 30-day content pillars, or script deliverables.",
      linkOptionLabel: "Strategy Doc / Brief Link",
      fileOptionLabel: "Strategy Document / PDF",
      linkInputLabel:
        "Shared Strategy Document / Brief Link (Google Docs, Notion, Slides)",
      linkInputPlaceholder: "https://docs.google.com/document/d/strategy-brief",
      fileInputLabel: "Strategy Document / Research Report URL (PDF, DOCX)",
      fileInputPlaceholder:
        "https://drive.google.com/file/d/strategy-brief.pdf",
      fileNamePlaceholder: "strategy-brief-v1.pdf",
      notesLabel: "Executive Summary & Findings",
      notesPlaceholder:
        "Summarize key findings, script angles, or strategic recommendations...",
      deliverableLinkBadge: "Strategy Doc Link",
      deliverableFileBadge: "Strategy Document",
      notesOnlyLabel: "Strategy Summary Notes",
      emptyDeliverableHint:
        "Submit a shared strategy doc link or compiled PDF report above.",
    };
  }

  if (/(web|dev|software|tech|code|app|site)/.test(fingerprint)) {
    return {
      category: "WEB",
      departmentName,
      departmentCode,
      badgeClass:
        "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25",
      defaultDeliverableMode: "VIDEO_LINK",
      sourceAssetLabel: "Repository, Wireframes & Spec Assets",
      sourceAssetActionLabel: "Open Specs",
      sourceAssetPlaceholder:
        "https://drive.google.com/drive/folders/web-project-specs",
      sourceAssetHelper:
        "Figma wireframes, copy deck, or staging repository references.",
      briefPlaceholder:
        "e.g. Responsive landing page build with CMS integration and speed optimization.",
      linkOptionLabel: "Staging / Demo Link",
      fileOptionLabel: "Technical Spec / Package",
      linkInputLabel: "Live Staging URL / Loom Walkthrough Link",
      linkInputPlaceholder: "https://staging.client-portal.com",
      fileInputLabel: "Technical Documentation or Build Archive URL",
      fileInputPlaceholder:
        "https://drive.google.com/file/d/release-handover.pdf",
      fileNamePlaceholder: "technical-handover.pdf",
      notesLabel: "Implementation & QA Notes",
      notesPlaceholder:
        "Share staging credentials, test checklist, or deployment notes...",
      deliverableLinkBadge: "Staging / Demo Link",
      deliverableFileBadge: "Technical Package",
      notesOnlyLabel: "Implementation Notes",
      emptyDeliverableHint:
        "Submit a staging/demo preview link or technical handover document above.",
    };
  }

  return {
    category: "CUSTOM",
    departmentName,
    departmentCode,
    badgeClass:
      "bg-brand-primary/10 text-brand-primary dark:text-brand-accent border border-brand-accent/25",
    defaultDeliverableMode: "DOCUMENT_FILE",
    sourceAssetLabel: `${departmentName} Source Materials URL`,
    sourceAssetActionLabel: "Open Source Files",
    sourceAssetPlaceholder:
      "https://drive.google.com/drive/folders/project-assets",
    sourceAssetHelper: `Shared folder containing source materials for ${departmentName}.`,
    briefPlaceholder: `Outline deliverables, specs, and timeline expectations for ${departmentName}.`,
    linkOptionLabel: `${departmentName} Preview Link`,
    fileOptionLabel: `${departmentName} Deliverable File`,
    linkInputLabel: `${departmentName} Deliverable Link (Drive, Cloud, Preview)`,
    linkInputPlaceholder: "https://drive.google.com/file/d/deliverable-preview",
    fileInputLabel: `${departmentName} File URL (PDF, Document, Archive)`,
    fileInputPlaceholder:
      "https://drive.google.com/file/d/deliverable-package.pdf",
    fileNamePlaceholder: "deliverable-package.pdf",
    notesLabel: `${departmentName} Delivery Notes`,
    notesPlaceholder: `Add context, handover remarks, or review notes for ${departmentName}...`,
    deliverableLinkBadge: `${departmentName} Link`,
    deliverableFileBadge: `${departmentName} File`,
    notesOnlyLabel: `${departmentName} Notes`,
    emptyDeliverableHint: `Submit your ${departmentName} link or deliverable file above.`,
  };
}

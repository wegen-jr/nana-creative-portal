"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  X,
} from "lucide-react";
import {
  DeliverableFetchError,
  fetchDeliverableBlob,
} from "@/utils/workspaceHelpers";

interface PdfPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileUrl: string | null;
  originalName?: string;
}

export default function PdfPreviewModal({
  isOpen,
  onClose,
  fileUrl,
  originalName,
}: PdfPreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("application/pdf");

  const displayName = originalName?.trim() || "deliverable.pdf";

  useEffect(() => {
    if (!isOpen || !fileUrl) {
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    void Promise.resolve().then(async () => {
      if (cancelled) return;
      setLoading(true);
      setError(null);
      setErrorStatus(null);
      setBlobUrl(null);

      try {
        const blob = await fetchDeliverableBlob(fileUrl, true);
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setMimeType(blob.type || "application/pdf");
        setBlobUrl(createdUrl);
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof DeliverableFetchError && err.status) {
          setErrorStatus(err.status);
        }
        setError(
          err instanceof Error
            ? err.message
            : "This file could not be retrieved from storage. Please ask the creator to re-upload the deliverable."
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, fileUrl]);

  if (!isOpen) return null;

  const isImage = mimeType.startsWith("image/");

  const handleOpenInNewTab = () => {
    if (blobUrl) {
      window.open(blobUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleDownload = () => {
    if (!blobUrl) return;
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = displayName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[88vh] rounded-2xl bg-bg-surface border border-border-subtle shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-border-subtle bg-bg-app/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-text-primary truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Deliverable Document Preview
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {blobUrl && (
              <>
                <button
                  type="button"
                  onClick={handleOpenInNewTab}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-border-subtle bg-bg-surface hover:border-brand-accent/60 text-xs font-bold text-text-primary hover:text-brand-accent inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Open in New Tab</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[38px] min-h-[38px] p-2 rounded-xl border border-border-subtle bg-bg-surface text-gray-500 hover:text-text-primary flex items-center justify-center cursor-pointer"
              aria-label="Close document preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 p-3 sm:p-4 bg-bg-app/40 overflow-hidden flex items-center justify-center">
          {loading ? (
            <div className="flex flex-col items-center gap-3 text-gray-400">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-500" />
              <p className="text-xs font-semibold">
                Fetching deliverable from storage...
              </p>
            </div>
          ) : error ? (
            <div className="max-w-md p-6 rounded-2xl bg-red-500/10 border border-red-500/30 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
              <p className="text-sm font-bold text-text-primary">
                Document Unavailable
              </p>
              <p className="text-xs text-red-600 dark:text-red-400 leading-relaxed">
                {error}
              </p>
              <p className="text-[11px] font-mono text-gray-500 dark:text-gray-400">
                File: {displayName}
                {errorStatus ? ` • HTTP ${errorStatus}` : ""}
              </p>
              {fileUrl && /^https?:\/\//i.test(fileUrl) && (
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-bg-surface border border-border-subtle text-xs font-bold text-text-primary hover:text-brand-accent transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Direct Link</span>
                </a>
              )}
            </div>
          ) : blobUrl ? (
            isImage ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={blobUrl}
                alt={displayName}
                className="max-h-full max-w-full rounded-xl object-contain shadow-md"
              />
            ) : (
              <iframe
                src={blobUrl}
                title={displayName}
                className="w-full h-full rounded-xl border border-border-subtle bg-white"
              />
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}

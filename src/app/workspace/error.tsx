"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

export default function WorkspaceSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error("Workspace segment error:", error);
    }
  }, [error]);

  return (
    <div className="min-h-[60vh] w-full flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-md rounded-3xl bg-bg-surface border border-border-subtle p-7 sm:p-9 shadow-xl text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center shadow-md border border-[#8CC63F]/30">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-bold uppercase tracking-wider">
            Temporary Display Issue
          </span>
          <h2 className="text-xl font-extrabold text-text-primary tracking-tight">
            Unable to display this module
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
            A temporary error interrupted this view. Please retry or return to your workspace overview.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] font-bold text-xs tracking-wide shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>

          <Link
            href="/workspace"
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-border-subtle bg-bg-app hover:bg-border-subtle/50 text-text-primary font-bold text-xs transition-colors flex items-center justify-center gap-2"
          >
            <Home className="w-4 h-4 text-[#8CC63F]" />
            <span>Go to Overview</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

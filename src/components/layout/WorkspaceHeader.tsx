"use client";

import { usePathname } from "next/navigation";
import { Send } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import {
  resolveUserFullName,
  resolveUserInitials,
} from "@/utils/userNameHelpers";

const BREADCRUMB_MAP: Record<string, string> = {
  "/workspace": "Overview",
  "/workspace/schedule": "Production Schedule",
  "/workspace/tasks": "My Tasks",
  "/workspace/submissions": "My Submissions",
  "/workspace/earnings": "My Earnings",
};

export default function WorkspaceHeader() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { openSubmitDrawer } = useWorkspace();

  const currentSection = BREADCRUMB_MAP[pathname] || "Creator Workspace";
  const displayName = resolveUserFullName(user);
  const userInitials = resolveUserInitials(user);

  const roleBadge = user?.role ? user.role.toUpperCase() : "";

  return (
    <header className="hidden lg:flex sticky top-0 z-20 h-16 bg-bg-surface border-b border-border-subtle px-6 sm:px-8 items-center justify-between transition-colors shadow-sm">
      {/* Dynamic Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs sm:text-sm">
        <span className="font-semibold text-gray-400 dark:text-gray-500">
          Workspace
        </span>
        <span className="text-gray-300 dark:text-gray-600 font-light">/</span>
        <span className="font-bold text-text-primary text-sm sm:text-base">
          {currentSection}
        </span>
      </div>

      {/* Quick CTA + Active Creator Profile */}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => openSubmitDrawer({ focusForm: true })}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-sm hover:shadow-md transition-all duration-200 flex items-center gap-2 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Submit Deliverable</span>
        </button>

        <div className="h-6 w-px bg-border-subtle" />

        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-brand-primary text-brand-accent font-bold text-xs flex items-center justify-center ring-1 ring-border-subtle shrink-0">
            {userInitials}
          </div>

          <div className="text-left min-w-0">
            <p className="text-xs font-bold text-text-primary leading-tight truncate">
              {displayName || user?.email || "—"}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              {roleBadge && (
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-brand-primary text-brand-accent uppercase tracking-wider">
                  {roleBadge}
                </span>
              )}
              {user?.email && (
                <span className="text-[10px] text-gray-400 font-mono truncate max-w-[180px]">
                  {user.email}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

"use client";

import { usePathname } from "next/navigation";
import WorkspaceSidebar from "@/components/layout/WorkspaceSidebar";
import WorkspaceHeader from "@/components/layout/WorkspaceHeader";
import PageTransition from "@/components/layout/PageTransition";
import AuthGuard from "@/components/auth/AuthGuard";
import ErrorBoundary from "@/components/common/ErrorBoundary";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import CreatorSubmissionDrawer from "@/components/workspace/CreatorSubmissionDrawer";

export default function WorkspaceRouteShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <ErrorBoundary
      homeHref="/workspace"
      title="Creator workspace encountered an issue"
      description="A temporary rendering issue occurred in the workspace frame. Click Retry to reload."
    >
      <AuthGuard requiredRole="USER">
        <WorkspaceProvider>
          <div className="min-h-screen bg-bg-app text-text-primary flex flex-col transition-colors duration-200">
            {/* Sidebar: Fixed Left on Desktop, Top Bar + Slide-Out Drawer on Mobile/Tablet */}
            <WorkspaceSidebar />

            {/* Main Container */}
            <div className="flex-1 flex flex-col lg:pl-64 transition-all duration-300 min-w-0">
              <WorkspaceHeader />

              <main className="flex-1 bg-bg-app p-4 sm:p-6 lg:p-8 min-w-0">
                <ErrorBoundary resetKey={pathname} homeHref="/workspace">
                  <PageTransition>{children}</PageTransition>
                </ErrorBoundary>
              </main>
            </div>

            {/* Global Deliverable Submission Drawer */}
            <CreatorSubmissionDrawer />
          </div>
        </WorkspaceProvider>
      </AuthGuard>
    </ErrorBoundary>
  );
}

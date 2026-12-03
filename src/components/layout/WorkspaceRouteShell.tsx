"use client";

import { usePathname } from "next/navigation";
import WorkspaceSidebar from "@/components/layout/WorkspaceSidebar";
import WorkspaceHeader from "@/components/layout/WorkspaceHeader";
import PageTransition from "@/components/layout/PageTransition";
import AuthGuard from "@/components/auth/AuthGuard";
import ErrorBoundary from "@/components/common/ErrorBoundary";
import { WorkspaceProvider, useWorkspace } from "@/contexts/WorkspaceContext";
import { useAuth } from "@/hooks/useAuth";
import CreatorSubmissionDrawer from "@/components/workspace/CreatorSubmissionDrawer";
import DeliverableDetailsDrawer from "@/components/common/DeliverableDetailsDrawer";

function WorkspaceGlobalDrawers() {
  const { user } = useAuth();
  const {
    companiesMap,
    servicesMap,
    tiersMap,
    detailsContext,
    closeDetailsDrawer,
    openSubmitDrawer,
  } = useWorkspace();

  const detailTask = detailsContext?.task || detailsContext?.payrollItem?.parentTask;
  const canSubmit = detailTask && detailTask.status !== "APPROVED";

  return (
    <>
      <CreatorSubmissionDrawer />
      <DeliverableDetailsDrawer
        isOpen={!!detailsContext}
        onClose={closeDetailsDrawer}
        context={detailsContext}
        companiesMap={companiesMap}
        servicesMap={servicesMap}
        tiersMap={tiersMap}
        currentUser={user}
        primaryActionLabel={
          canSubmit
            ? detailTask.status === "REVISION"
              ? "Submit Revision"
              : "Submit Deliverable"
            : undefined
        }
        onPrimaryAction={
          canSubmit
            ? (task) => openSubmitDrawer({ task, focusForm: true })
            : undefined
        }
      />
    </>
  );
}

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

            {/* Global Deliverable Submission & Details Drawers */}
            <WorkspaceGlobalDrawers />
          </div>
        </WorkspaceProvider>
      </AuthGuard>
    </ErrorBoundary>
  );
}

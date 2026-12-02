"use client";

import { usePathname } from "next/navigation";
import AdminSidebar from "@/components/layout/AdminSidebar";
import AdminHeader from "@/components/layout/AdminHeader";
import PageTransition from "@/components/layout/PageTransition";
import AuthGuard from "@/components/auth/AuthGuard";
import ErrorBoundary from "@/components/common/ErrorBoundary";

export default function AdminRouteShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <ErrorBoundary
      title="Portal workspace encountered an issue"
      description="A temporary rendering issue occurred in the portal frame. Click Retry to reload the workspace."
    >
      <AuthGuard>
        <div className="min-h-screen bg-bg-app text-text-primary flex flex-col transition-colors duration-200">
          {/* Sidebar: Fixed Left on Desktop, Top Bar + Drawer on Mobile/Tablet */}
          <AdminSidebar />

          {/* Main Container */}
          <div className="flex-1 flex flex-col lg:pl-64 transition-all duration-300 min-w-0">
            <AdminHeader />

            <main className="flex-1 bg-bg-app p-4 sm:p-6 lg:p-8 min-w-0">
              <ErrorBoundary resetKey={pathname}>
                <PageTransition>{children}</PageTransition>
              </ErrorBoundary>
            </main>
          </div>
        </div>
      </AuthGuard>
    </ErrorBoundary>
  );
}

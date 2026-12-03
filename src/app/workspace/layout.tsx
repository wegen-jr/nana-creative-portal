import type { Metadata } from "next";
import WorkspaceRouteShell from "@/components/layout/WorkspaceRouteShell";

export const metadata: Metadata = {
  title: "Creator Workspace | Nana Creative",
  description:
    "View assigned deliverables, submit video cuts and documents, and track approvals.",
};

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <WorkspaceRouteShell>{children}</WorkspaceRouteShell>;
}

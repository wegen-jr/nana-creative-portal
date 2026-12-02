import AdminRouteShell from "@/components/layout/AdminRouteShell";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminRouteShell>{children}</AdminRouteShell>;
}

"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { isAdminRole } from "@/services/authService";

interface AuthGuardProps {
  children: React.ReactNode;
  requiredRole?: "ADMIN" | "USER";
}

export default function AuthGuard({
  children,
  requiredRole = "ADMIN",
}: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { mounted, loading, isAuthenticated, user, logout } = useAuth();
  const redirectedRef = useRef(false);

  const userIsAdmin = isAdminRole(user?.role);
  const roleAuthorized =
    Boolean(user) &&
    (requiredRole === "ADMIN" ? userIsAdmin : !userIsAdmin);

  useEffect(() => {
    if (!mounted || loading) return;

    if (!isAuthenticated) {
      if (!redirectedRef.current) {
        redirectedRef.current = true;
        const target =
          pathname && pathname !== "/login"
            ? `/login?redirect=${encodeURIComponent(pathname)}`
            : "/login";
        router.replace(target);
      }
      return;
    }

    if (!user) {
      if (!redirectedRef.current) {
        redirectedRef.current = true;
        logout();
      }
      return;
    }

    if (requiredRole === "ADMIN" && !userIsAdmin) {
      if (!redirectedRef.current) {
        redirectedRef.current = true;
        router.replace("/workspace");
      }
      return;
    }

    if (requiredRole === "USER" && userIsAdmin) {
      if (!redirectedRef.current) {
        redirectedRef.current = true;
        router.replace("/admin");
      }
      return;
    }

    redirectedRef.current = false;
  }, [
    mounted,
    loading,
    isAuthenticated,
    user,
    userIsAdmin,
    requiredRole,
    pathname,
    router,
    logout,
  ]);

  if (!mounted || loading || !isAuthenticated || !roleAuthorized) {
    const statusLabel =
      mounted && !loading && isAuthenticated && user && !roleAuthorized
        ? requiredRole === "ADMIN"
          ? "Redirecting to your workspace..."
          : "Redirecting to Admin Portal..."
        : "Verifying session...";

    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-bg-app text-text-primary">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-accent" />
          <span className="text-xs font-semibold tracking-wider text-gray-400">
            {statusLabel}
          </span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

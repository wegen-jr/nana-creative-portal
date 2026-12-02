"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { mounted, loading, isAuthenticated } = useAuth();
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (!mounted || loading) return;

    if (!isAuthenticated && !redirectedRef.current) {
      redirectedRef.current = true;
      const target =
        pathname && pathname !== "/login"
          ? `/login?redirect=${encodeURIComponent(pathname)}`
          : "/login";
      router.replace(target);
    } else if (isAuthenticated) {
      redirectedRef.current = false;
    }
  }, [mounted, loading, isAuthenticated, pathname, router]);

  if (!mounted || loading || !isAuthenticated) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-bg-app text-text-primary">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-accent" />
          <span className="text-xs font-semibold tracking-wider text-gray-400">
            Verifying session...
          </span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

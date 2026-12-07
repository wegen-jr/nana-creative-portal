"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useTheme } from "next-themes";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  CheckSquare,
  ClipboardCheck,
  Wallet,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Send,
  Calendar,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useWorkspace } from "@/contexts/WorkspaceContext";

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  badgeTone?: "amber" | "accent";
}

export default function WorkspaceSidebar() {
  const pathname = usePathname();
  const { user, mounted, logout } = useAuth();
  const { metrics, openSubmitDrawer } = useWorkspace();
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);

  const mobileOpen = mobileMenuPath === pathname;

  const isRouteActive = (href: string) => {
    if (href === "/workspace") {
      return pathname === "/workspace";
    }
    return pathname.startsWith(href);
  };

  const isDark = mounted && theme === "dark";

  const navItems: NavItem[] = [
    {
      name: "Overview",
      href: "/workspace",
      icon: LayoutDashboard,
    },
    {
      name: "Production Schedule",
      href: "/workspace/schedule",
      icon: Calendar,
    },
    {
      name: "My Tasks",
      href: "/workspace/tasks",
      icon: CheckSquare,
      badge:
        metrics.assignedCount - metrics.approvedCount > 0
          ? metrics.assignedCount - metrics.approvedCount
          : undefined,
      badgeTone: "accent",
    },
    {
      name: "My Submissions",
      href: "/workspace/submissions",
      icon: ClipboardCheck,
      badge:
        metrics.revisionNeededCount > 0
          ? metrics.revisionNeededCount
          : undefined,
      badgeTone: "amber",
    },
    {
      name: "My Earnings",
      href: "/workspace/earnings",
      icon: Wallet,
    },
  ];

  const userInitials = user?.name
    ? user.name
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "NC";

  const sidebarContent = (isMobileView = false) => (
    <div className="h-full flex flex-col justify-between select-none">
      {/* TOP: Nana Creative Brand Logo + Creator Portal Subtitle */}
      <div>
        <div className="h-20 flex items-center justify-between px-5 border-b border-border-subtle">
          <Link
            href="/workspace"
            className="flex items-center gap-3 group overflow-hidden min-h-[44px]"
            onClick={() => setMobileMenuPath(null)}
          >
            <div className="relative w-10 h-10 rounded-full bg-brand-primary border-2 border-brand-accent flex items-center justify-center shadow-md shrink-0 group-hover:scale-105 transition-transform overflow-hidden p-2">
              <Image
                src="/images/logo.png"
                alt="Nana Creative"
                width={26}
                height={26}
                className="object-contain filter brightness-0 invert"
                priority
              />
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-brand-accent ring-2 ring-bg-surface" />
            </div>

            {(!collapsed || isMobileView) && (
              <div className="min-w-0 transition-opacity duration-200">
                <span className="block font-extrabold tracking-[0.18em] text-sm text-text-primary truncate">
                  NANA CREATIVE
                </span>
                <span className="block text-[10px] font-bold text-brand-accent tracking-widest uppercase truncate font-mono">
                  CREATOR PORTAL
                </span>
              </div>
            )}
          </Link>

          {!isMobileView && (
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-gray-400 hover:text-text-primary hover:bg-border-subtle/50 transition-colors cursor-pointer"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <ChevronRight size={17} />
              ) : (
                <ChevronLeft size={17} />
              )}
            </button>
          )}

          {isMobileView && (
            <button
              type="button"
              onClick={() => setMobileMenuPath(null)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-text-primary hover:bg-border-subtle/50 transition-colors cursor-pointer"
              aria-label="Close menu"
            >
              <X size={20} />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="px-3 py-5 space-y-1.5 overflow-y-auto max-h-[calc(100vh-200px)]">
          {(!collapsed || isMobileView) && (
            <div className="px-3.5 pb-1.5 text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest font-mono">
              Workspace
            </div>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuPath(null)}
                title={collapsed && !isMobileView ? item.name : undefined}
                className={`group flex items-center gap-3.5 px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ${
                  active
                    ? "bg-brand-primary text-white border-l-4 border-brand-accent shadow-md shadow-[#0B3B24]/30"
                    : "text-gray-500 dark:text-gray-300 hover:text-text-primary hover:bg-border-subtle/40 border-l-4 border-transparent hover:-translate-y-0.5"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    active
                      ? "text-brand-accent"
                      : "text-gray-400 group-hover:text-brand-accent"
                  }`}
                />

                {(!collapsed || isMobileView) && (
                  <>
                    <span className="flex-1 truncate">{item.name}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          item.badgeTone === "amber"
                            ? "bg-amber-500/20 text-amber-500"
                            : active
                            ? "bg-brand-accent text-brand-primary"
                            : "bg-bg-app border border-border-subtle text-text-primary"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </Link>
            );
          })}

          {isMobileView && (
            <div className="pt-3 px-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuPath(null);
                  openSubmitDrawer({ focusForm: true });
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-accent text-white hover:text-brand-primary font-bold text-xs tracking-wide shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Submit Deliverable</span>
              </button>
            </div>
          )}
        </nav>
      </div>

      {/* BOTTOM: Theme Toggle & Logout */}
      <div className="p-3 border-t border-border-subtle space-y-2">
        {isMobileView && user && (
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-bg-app border border-border-subtle mb-2">
            <div className="w-8 h-8 rounded-full bg-brand-primary text-brand-accent font-bold text-xs flex items-center justify-center ring-1 ring-border-subtle shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-text-primary truncate">
                {user.name}
              </p>
              <p className="text-[10px] text-gray-400 font-mono truncate">
                {user.email}
              </p>
            </div>
          </div>
        )}

        {/* Theme Toggle Switch */}
        <div
          className={`flex items-center ${
            collapsed && !isMobileView ? "justify-center" : "justify-between"
          } p-2 rounded-xl bg-bg-app border border-border-subtle`}
        >
          {(!collapsed || isMobileView) && (
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 pl-1">
              Theme
            </span>
          )}

          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            className="flex items-center gap-2 px-2.5 min-h-[40px] rounded-lg text-gray-500 dark:text-gray-300 hover:text-brand-accent hover:bg-border-subtle/50 transition-colors cursor-pointer"
            aria-label="Toggle light/dark theme"
            title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {isDark ? (
              <>
                <Moon className="w-4 h-4 text-brand-accent" />
                {(!collapsed || isMobileView) && (
                  <span className="text-xs font-bold text-text-primary">
                    Dark
                  </span>
                )}
              </>
            ) : (
              <>
                <Sun className="w-4 h-4 text-amber-500" />
                {(!collapsed || isMobileView) && (
                  <span className="text-xs font-bold text-text-primary">
                    Light
                  </span>
                )}
              </>
            )}
          </button>
        </div>

        {/* Logout Button */}
        <button
          type="button"
          onClick={logout}
          title={collapsed && !isMobileView ? "Logout" : undefined}
          className={`w-full min-h-[44px] flex items-center ${
            collapsed && !isMobileView
              ? "justify-center"
              : "justify-start gap-3"
          } px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-gray-500 dark:text-gray-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-all duration-200 cursor-pointer group`}
        >
          <LogOut className="w-5 h-5 shrink-0 text-gray-400 group-hover:text-red-500 transition-colors" />
          {(!collapsed || isMobileView) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile & Tablet Top Navigation Header */}
      <div className="lg:hidden sticky top-0 left-0 right-0 h-16 bg-bg-surface text-text-primary z-30 px-4 flex items-center justify-between border-b border-border-subtle shadow-sm">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuPath(pathname)}
            className="min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-xl text-text-primary hover:bg-border-subtle/50 transition-colors cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu size={22} className="text-text-primary" />
          </button>

          <Link
            href="/workspace"
            className="flex items-center gap-2.5 min-h-[44px]"
          >
            <div className="w-8 h-8 rounded-full bg-brand-primary border border-brand-accent flex items-center justify-center p-1.5 shadow-sm">
              <Image
                src="/images/logo.png"
                alt="Nana"
                width={20}
                height={20}
                className="filter brightness-0 invert"
              />
            </div>
            <div className="min-w-0">
              <span className="block font-extrabold text-xs tracking-widest text-text-primary truncate">
                NANA CREATIVE
              </span>
              <span className="block text-[9px] font-bold text-brand-accent tracking-widest uppercase font-mono">
                CREATOR PORTAL
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-500 dark:text-gray-300 hover:bg-border-subtle/50 transition-colors cursor-pointer"
            aria-label="Toggle theme"
          >
            {isDark ? (
              <Moon className="w-4 h-4 text-brand-accent" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
          </button>
          <div className="w-9 h-9 rounded-full bg-brand-primary text-brand-accent font-bold text-xs flex items-center justify-center ring-1 ring-border-subtle">
            {userInitials}
          </div>
        </div>
      </div>

      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden lg:flex fixed top-0 left-0 bottom-0 z-30 bg-bg-surface text-text-primary border-r border-border-subtle flex-col transition-all duration-300 shadow-xl ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile & Tablet Animated Slide-Out Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm cursor-pointer"
              onClick={() => setMobileMenuPath(null)}
            />

            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="relative z-10 w-72 max-w-[85vw] h-full bg-bg-surface text-text-primary shadow-2xl border-r border-border-subtle"
              onClick={(e) => e.stopPropagation()}
            >
              {sidebarContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

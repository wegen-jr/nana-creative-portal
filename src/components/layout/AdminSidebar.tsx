"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useTheme } from "next-themes";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Users,
  Users2,
  TrendingUp,
  FileEdit,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Building2,
  Briefcase,
  Tags,
  CheckSquare,
  ClipboardCheck,
  Wallet,
  Settings,
  Calendar,
  Landmark,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavSection {
  label?: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      {
        name: "Overview",
        href: "/admin",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        name: "Production Schedule",
        href: "/admin/schedule",
        icon: Calendar,
      },
      {
        name: "Tasks",
        href: "/admin/tasks",
        icon: CheckSquare,
      },
      {
        name: "Task Submissions",
        href: "/admin/task-submissions",
        icon: ClipboardCheck,
      },
      {
        name: "Payroll (10th)",
        href: "/admin/payroll",
        icon: Wallet,
      },
      {
        name: "Revenue & Finance",
        href: "/admin/finance",
        icon: Landmark,
      },
    ],
  },
  {
    label: "Directory & Management",
    items: [
      {
        name: "Companies",
        href: "/admin/companies",
        icon: Building2,
      },
      {
        name: "Services",
        href: "/admin/services",
        icon: Briefcase,
      },
      {
        name: "Pricing Tiers",
        href: "/admin/tiers",
        icon: Tags,
      },
    ],
  },
  {
    label: "Portal & Growth",
    items: [
      {
        name: "Contact Requests",
        href: "/admin/contacts",
        icon: Inbox,
      },
      {
        name: "Manage Users",
        href: "/admin/users",
        icon: Users,
      },
      {
        name: "Blog Editor",
        href: "/admin/blogs",
        icon: FileEdit,
      },
      {
        name: "Manage Partners",
        href: "/admin/partners",
        icon: Users2,
      },
      {
        name: "TikTok Analytics",
        href: "/admin/analytics",
        icon: TrendingUp,
      },
      {
        name: "Settings",
        href: "/admin/settings",
        icon: Settings,
      },
    ],
  },
];

export default function AdminSidebar() {
  const pathname = usePathname();
  const { user, mounted, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);

  const mobileOpen = mobileMenuPath === pathname;

  const isRouteActive = (href: string) => {
    if (href === "/admin") {
      return pathname === "/admin";
    }
    return pathname.startsWith(href);
  };

  const isDark = mounted && theme === "dark";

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
      {/* TOP: Clean Horizontal Nana Creative Logo */}
      <div>
        <div className="h-20 flex items-center justify-between px-5 border-b border-border-subtle">
          <Link
            href="/admin"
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
                  Internal Portal
                </span>
              </div>
            )}
          </Link>

          {/* Desktop Collapse Toggle */}
          {!isMobileView && (
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg text-gray-400 hover:text-text-primary hover:bg-border-subtle/50 transition-colors cursor-pointer"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
            </button>
          )}

          {/* Mobile Close Button */}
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

        {/* MIDDLE: Decluttered Routing Links Grouped by Section */}
        <nav className="px-3 py-4 space-y-4 overflow-y-auto max-h-[calc(100vh-190px)]">
          {NAV_SECTIONS.map((section, sIdx) => (
            <div key={sIdx} className="space-y-1">
              {section.label && (!collapsed || isMobileView) && (
                <div className="px-3.5 pt-2 pb-1 text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest font-mono">
                  {section.label}
                </div>
              )}
              {section.label && collapsed && !isMobileView && (
                <div className="my-2 border-t border-border-subtle/50 mx-2" />
              )}

              {section.items.map((item) => {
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
                      <span className="flex-1 truncate">{item.name}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* BOTTOM: Theme Toggle & Logout Button */}
      <div className="p-3 border-t border-border-subtle space-y-2">
        {/* User preview on mobile drawer */}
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

        {/* Prominent Logout Button */}
        <button
          type="button"
          onClick={logout}
          title={collapsed && !isMobileView ? "Logout" : undefined}
          className={`w-full min-h-[44px] flex items-center ${
            collapsed && !isMobileView ? "justify-center" : "justify-start gap-3"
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

          <Link href="/admin" className="flex items-center gap-2.5 min-h-[44px]">
            <div className="w-8 h-8 rounded-full bg-brand-primary border border-brand-accent flex items-center justify-center p-1.5 shadow-sm">
              <Image
                src="/images/logo.png"
                alt="Nana"
                width={20}
                height={20}
                className="filter brightness-0 invert"
              />
            </div>
            <span className="font-extrabold text-xs tracking-widest text-text-primary truncate">
              NANA CREATIVE
            </span>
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

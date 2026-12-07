"use client";

import { useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { RefreshCw } from "lucide-react";
import { UserResponseDto } from "@/types/api.types";
import { resolveUserFirstName } from "@/utils/userNameHelpers";

interface GreetingHeroSummaryPill {
  label: string;
  value: string | number;
  tone?: "emerald" | "amber" | "default";
}

interface GreetingHeroProps {
  user: UserResponseDto | null | undefined;
  roleBadge: "Creative Workspace" | "Executive Command";
  subtitle: string;
  summaryPills?: GreetingHeroSummaryPill[];
  isRefreshing?: boolean;
  onRefresh?: () => void;
  primaryActionLabel: string;
  primaryActionIcon?: React.ReactNode;
  onPrimaryAction?: () => void;
  primaryActionHref?: string;
}

function getTimeOfDayGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 18) return "Good Afternoon";
  return "Good Evening";
}

function formatHeroDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export default function GreetingHero({
  user,
  roleBadge,
  subtitle,
  summaryPills = [],
  isRefreshing = false,
  onRefresh,
  primaryActionLabel,
  primaryActionIcon,
  onPrimaryAction,
  primaryActionHref,
}: GreetingHeroProps) {
  const firstName = useMemo(() => resolveUserFirstName(user), [user]);

  const { greeting, formattedDate } = useMemo(() => {
    const now = new Date();
    return {
      greeting: getTimeOfDayGreeting(now),
      formattedDate: formatHeroDate(now),
    };
  }, []);

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
      className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-white dark:bg-[#1B263B] border border-[#E8F3EC] dark:border-[#0B3B24]/70 shadow-sm"
    >
      {/* Subtle Ambient Radial Mesh Glow (Deep Forest Emerald & Sprout Lime) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-[#8CC63F]/15 dark:bg-[#8CC63F]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-[#0B3B24]/10 dark:bg-[#0B3B24]/45 blur-3xl"
      />

      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Eyebrow Date & Role Pill + Greeting Headline + Subtitle */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.05, ease: EASE_OUT_EXPO }}
          className="space-y-3 min-w-0"
        >
          {/* Top Eyebrow Row */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F7F9F8] dark:bg-[#08101A]/70 border border-[#E8F3EC] dark:border-[#0B3B24] text-[11px] font-bold text-text-primary">
              <span className="w-2 h-2 rounded-full bg-[#8CC63F] animate-pulse shrink-0" />
              <span>{formattedDate}</span>
            </span>

            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#0B3B24] text-[#8CC63F] text-[10px] font-extrabold uppercase tracking-widest font-mono">
              {roleBadge}
            </span>
          </div>

          {/* Main Salutation */}
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-text-primary leading-tight">
            {greeting}
            {firstName ? (
              <>
                , <span className="text-[#8CC63F]">{firstName}</span>
              </>
            ) : null}
          </h1>

          {/* Subtitle */}
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        </motion.div>

        {/* Right: Quick-Summary Pill(s) + Refresh + Primary CTA */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.12, ease: EASE_OUT_EXPO }}
          className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center lg:items-end xl:items-center gap-3 shrink-0"
        >
          {/* Live Summary Pills */}
          {summaryPills.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {summaryPills.map((pill) => {
                const toneClass =
                  pill.tone === "amber"
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                    : pill.tone === "emerald"
                    ? "bg-[#8CC63F]/15 border-[#8CC63F]/40 text-[#0B3B24] dark:text-[#8CC63F]"
                    : "bg-[#F7F9F8] dark:bg-[#08101A]/70 border-[#E8F3EC] dark:border-[#0B3B24] text-text-primary";

                return (
                  <div
                    key={pill.label}
                    className={`px-3.5 py-2 rounded-2xl border text-xs font-bold flex items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5 ${toneClass}`}
                  >
                    <span className="font-mono font-extrabold text-sm">
                      {pill.value}
                    </span>
                    <span className="text-[11px] font-semibold opacity-85">
                      {pill.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-[#E8F3EC] dark:border-[#0B3B24] bg-[#F7F9F8] dark:bg-[#08101A]/70 text-gray-600 dark:text-gray-300 hover:text-text-primary hover:border-[#8CC63F]/60 transition-all flex items-center justify-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50"
                title="Refresh overview"
              >
                <RefreshCw
                  className={`w-4 h-4 ${
                    isRefreshing ? "animate-spin text-[#8CC63F]" : ""
                  }`}
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}

            {primaryActionHref ? (
              <Link
                href={primaryActionHref}
                className="min-h-[44px] flex-1 sm:flex-initial px-5 py-2.5 rounded-2xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] font-extrabold text-xs tracking-wide shadow-md hover:shadow-lg transition-all duration-300 flex items-center justify-center gap-2 hover:-translate-y-0.5"
              >
                {primaryActionIcon}
                <span>{primaryActionLabel}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={onPrimaryAction}
                className="min-h-[44px] flex-1 sm:flex-initial px-5 py-2.5 rounded-2xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] font-extrabold text-xs tracking-wide shadow-md hover:shadow-lg transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer hover:-translate-y-0.5"
              >
                {primaryActionIcon}
                <span>{primaryActionLabel}</span>
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </motion.section>
  );
}

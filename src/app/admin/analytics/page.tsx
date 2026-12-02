"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { RefreshCw } from "lucide-react";
import AwaitingIntegration from "@/components/common/AwaitingIntegration";
import { analyticsService } from "@/services/analyticsService";
import { TikTokAnalytics } from "@/types/api.types";
import { useToast } from "@/contexts/ToastContext";
import { safeNumber } from "@/utils/apiHelpers";

export default function TikTokAnalyticsPage() {
  const toast = useToast();
  const mountedRef = useRef(true);

  const [analytics, setAnalytics] = useState<TikTokAnalytics | null>(null);
  const [isPinging, setIsPinging] = useState(true);

  const checkAnalyticsEndpoint = useCallback(
    async (showToastOnSuccess = false) => {
      setIsPinging(true);
      try {
        const data = await analyticsService.getTikTokAnalytics();
        if (!mountedRef.current) return;
        setAnalytics(data);
        if (data && showToastOnSuccess) {
          toast.success("TikTok analytics updated");
        }
      } catch {
        // Handled cleanly via AwaitingIntegration fallback
      } finally {
        if (mountedRef.current) {
          setIsPinging(false);
        }
      }
    },
    [toast]
  );

  useEffect(() => {
    mountedRef.current = true;
    void Promise.resolve().then(() => {
      if (mountedRef.current) {
        void checkAnalyticsEndpoint(false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [checkAnalyticsEndpoint]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-surface rounded-2xl border border-border-subtle p-6 sm:p-8 shadow-sm transition-colors">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse" />
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider">
              Audience &amp; Reach
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-text-primary tracking-tight">
            TikTok Creator Analytics
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
            Real-time analytics and performance metrics for brand creators and campaigns.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void checkAnalyticsEndpoint(true)}
          disabled={isPinging}
          className="min-h-[44px] p-3 rounded-xl border border-border-subtle text-gray-500 hover:text-text-primary hover:bg-border-subtle/50 transition-colors flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          title="Refresh Analytics"
        >
          <RefreshCw
            className={`w-4 h-4 ${isPinging ? "animate-spin text-brand-accent" : ""}`}
          />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {analytics ? (
        <div className="bg-bg-surface rounded-2xl border border-border-subtle p-6 shadow-sm">
          <p className="text-sm font-bold text-text-primary">
            Performance Overview
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
              <span className="text-xs text-gray-400">Total Views</span>
              <p className="text-xl font-bold text-text-primary mt-1">
                {safeNumber(analytics.totalViews).toLocaleString()}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
              <span className="text-xs text-gray-400">Total Followers</span>
              <p className="text-xl font-bold text-text-primary mt-1">
                {safeNumber(analytics.totalFollowers).toLocaleString()}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-bg-app border border-border-subtle">
              <span className="text-xs text-gray-400">Engagement Rate</span>
              <p className="text-xl font-bold text-text-primary mt-1">
                {safeNumber(analytics.engagementRate)}%
              </p>
            </div>
          </div>
        </div>
      ) : (
        <AwaitingIntegration
          moduleName="TikTok Creator Analytics"
          description="Audience reach and creator performance analytics are currently in development and will be available in an upcoming release."
          onRefresh={() => void checkAnalyticsEndpoint(true)}
          isRefreshing={isPinging}
        />
      )}
    </div>
  );
}

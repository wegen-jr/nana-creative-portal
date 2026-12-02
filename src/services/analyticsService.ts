import apiClient from "./apiClient";
import { blogService } from "./blogService";
import { userService } from "./userService";
import { TikTokAnalytics } from "@/types/api.types";
import { settledValue, unwrapItem } from "@/utils/apiHelpers";

export interface LiveSystemMetrics {
  totalPublishedPosts: number;
  totalSystemUsers: number;
  apiStatus: "operational" | "degraded" | "checking";
  latencyMs?: number;
}

/**
 * Analytics Service consuming live portal endpoints.
 */
export const analyticsService = {
  async getLiveSystemMetrics(): Promise<LiveSystemMetrics> {
    const startTime = Date.now();
    const [postsResult, usersResult] = await Promise.allSettled([
      blogService.getAllPosts(),
      userService.getAllUsers(),
    ]);

    const posts = settledValue(postsResult, []);
    const users = settledValue(usersResult, []);
    const status =
      postsResult.status === "fulfilled" ? "operational" : "degraded";

    return {
      totalPublishedPosts: posts.length,
      totalSystemUsers: users.length,
      apiStatus: status,
      latencyMs: Date.now() - startTime,
    };
  },

  async getTikTokAnalytics(): Promise<TikTokAnalytics | null> {
    try {
      const response = await apiClient.get<unknown>("/analytics/tiktok");
      return unwrapItem<TikTokAnalytics>(response.data) || null;
    } catch {
      return null;
    }
  },
};

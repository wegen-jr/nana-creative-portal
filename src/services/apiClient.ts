import axios, {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from "axios";

const DEFAULT_API_URL = "https://nana-backend-2jvy.onrender.com";
const configuredApiUrl =
  process.env.NEXT_PUBLIC_API_URL?.trim() || DEFAULT_API_URL;

export const API_BASE_URL =
  configuredApiUrl.replace(/\/+$/, "") || DEFAULT_API_URL;

export const AUTH_TOKEN_KEY = "nana_auth_token";
export const USER_DATA_KEY = "nana_user_data";

const LEGACY_TOKEN_KEYS = [
  "token",
  "access_token",
  "accessToken",
  "admin_token",
  "user_token",
  "nana_access_token",
  AUTH_TOKEN_KEY,
  USER_DATA_KEY,
];

export function clearAllAuthStorage(): void {
  if (typeof window === "undefined") return;
  LEGACY_TOKEN_KEYS.forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // ignore storage errors
    }
  });
}

function decodeJwtUserUuid(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as Record<string, unknown>;
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    for (const candidate of [
      payload.id,
      payload.sub,
      payload.userId,
      payload.uid,
    ]) {
      if (typeof candidate === "string" && uuidRegex.test(candidate.trim())) {
        return candidate.trim();
      }
    }
  } catch {
    // ignore malformed JWT
  }
  return null;
}

/**
 * Axios client configured for Nana Creative Admin Portal.
 * Uses a 30-second timeout to accommodate server cold starts, injects JWT Bearer
 * tokens, lets browser set multipart boundaries for FormData, and handles 401s cleanly.
 */
export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    Accept: "application/json",
  },
});

// Request Interceptor: Attach JWT Bearer Token & verify JWT matches stored user
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      if (token && config.headers && !config.headers.Authorization) {
        const jwtUuid = decodeJwtUserUuid(token);
        const rawUser = localStorage.getItem(USER_DATA_KEY);
        if (jwtUuid && rawUser) {
          try {
            const parsedUser = JSON.parse(rawUser) as { id?: string };
            if (
              parsedUser?.id &&
              /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
                parsedUser.id.trim()
              ) &&
              parsedUser.id.trim().toLowerCase() !== jwtUuid.toLowerCase()
            ) {
              clearAllAuthStorage();
              window.dispatchEvent(new Event("nana_auth_unauthorized"));
              return Promise.reject(
                new Error("Session mismatch detected. Please sign in again.")
              );
            }
          } catch {
            // ignore JSON parse error
          }
        }
        config.headers.Authorization = `Bearer ${token}`;
      }
    }

    if (typeof FormData !== "undefined" && config.data instanceof FormData) {
      if (config.headers) {
        delete config.headers["Content-Type"];
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Global 401 Unauthorized handling without redirect loops
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const requestUrl = error.config?.url || "";
    const isLoginRequest = requestUrl.includes("/auth/login");

    if (error.response?.status === 401 && !isLoginRequest) {
      if (typeof window !== "undefined") {
        clearAllAuthStorage();
        window.dispatchEvent(new Event("nana_auth_unauthorized"));
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;

import axios, {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from "axios";

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim() || "";

export const API_BASE_URL = configuredApiUrl.replace(/\/+$/, "");

if (!API_BASE_URL && typeof window !== "undefined") {
  console.error(
    "API base URL is not configured. Set NEXT_PUBLIC_API_URL in your environment."
  );
}

export const AUTH_TOKEN_KEY = "nana_auth_token";
export const USER_DATA_KEY = "nana_user_data";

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

// Request Interceptor: Attach JWT Bearer Token & handle FormData headers
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      if (token && config.headers && !config.headers.Authorization) {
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
        localStorage.removeItem(AUTH_TOKEN_KEY);
        localStorage.removeItem(USER_DATA_KEY);
        window.dispatchEvent(new Event("nana_auth_unauthorized"));
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;

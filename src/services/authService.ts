import apiClient, { AUTH_TOKEN_KEY, USER_DATA_KEY } from "./apiClient";
import { AuthResponse, LoginDto, UserResponseDto } from "@/types/api.types";
import { unwrapItem } from "@/utils/apiHelpers";

function decodeJwtClaims(token: string): Partial<UserResponseDto> {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return {};
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    const payload = JSON.parse(json) as {
      sub?: string;
      id?: string;
      email?: string;
      name?: string;
      role?: string;
    };
    return {
      id: payload.sub || payload.id,
      email: payload.email,
      name: payload.name,
      role: payload.role === "ADMIN" || payload.role === "admin" ? "ADMIN" : "USER",
    };
  } catch {
    return {};
  }
}

/**
 * Authentication Service consuming /auth/login and /user/me.
 */
export const authService = {
  async login(credentials: LoginDto): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse | { data: AuthResponse }>(
      "/auth/login",
      credentials
    );

    const unwrapped = unwrapItem<AuthResponse>(response.data);
    const token =
      unwrapped?.access_token ||
      unwrapped?.accessToken ||
      "";

    if (!token) {
      throw new Error("No access token returned by server.");
    }

    if (typeof window !== "undefined") {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    }

    try {
      const profileResponse = await apiClient.get<
        UserResponseDto | { data: UserResponseDto }
      >("/user/me", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const profile = unwrapItem<UserResponseDto>(profileResponse.data);

      if (typeof window !== "undefined" && profile) {
        localStorage.setItem(USER_DATA_KEY, JSON.stringify(profile));
        window.dispatchEvent(new Event("nana_auth_change"));
      }

      return {
        ...unwrapped,
        access_token: token,
        user: profile,
      };
    } catch {
      const claims = decodeJwtClaims(token);
      const fallbackIdentity: UserResponseDto = {
        id: claims.id || "",
        name:
          claims.name ||
          credentials.email.split("@")[0] ||
          "Workspace User",
        email: claims.email || credentials.email,
        role: claims.role || "USER",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      if (typeof window !== "undefined") {
        localStorage.setItem(USER_DATA_KEY, JSON.stringify(fallbackIdentity));
        window.dispatchEvent(new Event("nana_auth_change"));
      }
      return {
        ...unwrapped,
        access_token: token,
        user: fallbackIdentity,
      };
    }
  },

  async getProfile(): Promise<UserResponseDto | null> {
    try {
      const response = await apiClient.get<
        UserResponseDto | { data: UserResponseDto }
      >("/user/me");
      const profile = unwrapItem<UserResponseDto>(response.data);
      if (typeof window !== "undefined" && profile && profile.id) {
        localStorage.setItem(USER_DATA_KEY, JSON.stringify(profile));
      }
      return profile || null;
    } catch {
      return this.getStoredUser();
    }
  },

  logout(): void {
    if (typeof window !== "undefined") {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      localStorage.removeItem(USER_DATA_KEY);
      window.dispatchEvent(new Event("nana_auth_change"));
    }
  },

  isAuthenticated(): boolean {
    if (typeof window === "undefined") return false;
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    return Boolean(token && token.trim().length > 0);
  },

  getToken(): string | null {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(AUTH_TOKEN_KEY);
  },

  getStoredUser(): UserResponseDto | null {
    if (typeof window === "undefined") return null;
    const raw = localStorage.getItem(USER_DATA_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserResponseDto;
    } catch {
      return null;
    }
  },
};

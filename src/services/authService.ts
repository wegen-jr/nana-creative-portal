import apiClient, { AUTH_TOKEN_KEY, USER_DATA_KEY } from "./apiClient";
import { AuthResponse, LoginDto, UserResponseDto } from "@/types/api.types";
import { unwrapItem } from "@/utils/apiHelpers";

export function isAdminRole(role?: unknown): boolean {
  return typeof role === "string" && role.trim().toUpperCase() === "ADMIN";
}

export function normalizeUserRole(role?: unknown): string {
  if (typeof role !== "string" || !role.trim()) {
    return "USER";
  }
  const upper = role.trim().toUpperCase();
  if (upper === "ADMIN") return "ADMIN";
  if (upper === "USER") return "USER";
  return upper;
}

function decodeJwtClaims(token: string): Partial<UserResponseDto> | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    const payload = JSON.parse(json) as {
      sub?: string;
      id?: string;
      email?: string;
      name?: string;
      role?: string;
      exp?: number;
    };
    if (
      typeof payload.exp === "number" &&
      payload.exp * 1000 < Date.now()
    ) {
      return null;
    }
    return {
      id: payload.sub || payload.id,
      email: payload.email,
      name: payload.name,
      role: normalizeUserRole(payload.role),
    };
  } catch {
    return null;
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
      const claims = decodeJwtClaims(token) || {};
      const loginUser = unwrapped?.user;
      const fallbackIdentity: UserResponseDto = {
        id: loginUser?.id || claims.id || "",
        name:
          loginUser?.name ||
          claims.name ||
          credentials.email.split("@")[0] ||
          "Workspace User",
        email: loginUser?.email || claims.email || credentials.email,
        role: loginUser?.role || claims.role || "USER",
        createdAt: loginUser?.createdAt || new Date().toISOString(),
        updatedAt: loginUser?.updatedAt || new Date().toISOString(),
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
      const stored = this.getStoredUser();
      if (stored) return stored;

      const token = this.getToken();
      if (!token) return null;

      const claims = decodeJwtClaims(token);
      if (!claims) return null;

      return {
        id: claims.id || "",
        name:
          claims.name ||
          claims.email?.split("@")[0] ||
          "Workspace User",
        email: claims.email || "",
        role: claims.role || "USER",
        createdAt: "",
        updatedAt: "",
      };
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

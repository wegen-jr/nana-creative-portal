import apiClient, { AUTH_TOKEN_KEY, USER_DATA_KEY } from "./apiClient";
import { AuthResponse, LoginDto, UserResponseDto } from "@/types/api.types";
import {
  isUuidV4,
  isValidUuid,
  unwrapItem,
  unwrapList,
} from "@/utils/apiHelpers";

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

interface JwtRawPayload {
  sub?: unknown;
  id?: unknown;
  userId?: unknown;
  uid?: unknown;
  email?: unknown;
  name?: unknown;
  role?: unknown;
  exp?: unknown;
  user?: {
    id?: unknown;
    email?: unknown;
    name?: unknown;
    role?: unknown;
  };
}

function decodeBase64UrlToUtf8(base64Url: string): string {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(
    base64.length + ((4 - (base64.length % 4)) % 4),
    "="
  );
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder("utf-8").decode(bytes);
  }
  return binary;
}

function pickFirstValidUuid(...candidates: unknown[]): string | null {
  for (const candidate of candidates) {
    if (isUuidV4(candidate)) return candidate.trim();
  }
  for (const candidate of candidates) {
    if (isValidUuid(candidate)) return candidate.trim();
  }
  return null;
}

function decodeJwtClaims(token: string): Partial<UserResponseDto> | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const json = decodeBase64UrlToUtf8(parts[1]);
    const payload = JSON.parse(json) as JwtRawPayload;
    if (
      typeof payload.exp === "number" &&
      payload.exp * 1000 < Date.now()
    ) {
      return null;
    }

    const uuid = pickFirstValidUuid(
      payload.id,
      payload.sub,
      payload.userId,
      payload.uid,
      payload.user?.id
    );
    const email =
      typeof payload.email === "string"
        ? payload.email
        : typeof payload.user?.email === "string"
        ? payload.user.email
        : undefined;
    const name =
      typeof payload.name === "string"
        ? payload.name
        : typeof payload.user?.name === "string"
        ? payload.user.name
        : undefined;
    const rawRole = payload.role ?? payload.user?.role;

    return {
      id: uuid || "",
      email,
      name,
      role: normalizeUserRole(rawRole),
    };
  } catch {
    return null;
  }
}

function unwrapProfilePayload(raw: unknown): UserResponseDto | null {
  const item = unwrapItem<
    UserResponseDto & { user?: UserResponseDto }
  >(raw);
  if (!item || typeof item !== "object") return null;
  if (item.user && typeof item.user === "object") {
    return item.user;
  }
  return item as UserResponseDto;
}

function findUuidByEmail(
  email: string | undefined,
  users: UserResponseDto[] | undefined
): string | null {
  if (!email || !Array.isArray(users) || users.length === 0) return null;
  const targetEmail = email.trim().toLowerCase();
  if (!targetEmail) return null;
  const match = users.find(
    (u) => u?.email && u.email.trim().toLowerCase() === targetEmail
  );
  return match && isValidUuid(match.id) ? match.id.trim() : null;
}

/**
 * Authentication Service consuming /auth/login, /user/me, and /user (UUID lookup fallback).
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

    const claims = decodeJwtClaims(token) || {};

    try {
      const profileResponse = await apiClient.get<unknown>("/user/me", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const profile = unwrapProfilePayload(profileResponse.data);
      const validId =
        pickFirstValidUuid(
          profile?.id,
          unwrapped?.user?.id,
          claims.id
        ) || "";

      const mergedProfile: UserResponseDto = {
        id: validId,
        name:
          profile?.name ||
          unwrapped?.user?.name ||
          claims.name ||
          credentials.email.split("@")[0] ||
          "Workspace User",
        email:
          profile?.email ||
          unwrapped?.user?.email ||
          claims.email ||
          credentials.email,
        role: normalizeUserRole(
          profile?.role || unwrapped?.user?.role || claims.role
        ),
        createdAt: profile?.createdAt || new Date().toISOString(),
        updatedAt: profile?.updatedAt || new Date().toISOString(),
      };

      // Secondary fallback if /user/me and JWT lacked a valid UUID and user is Admin
      if (!isValidUuid(mergedProfile.id) && isAdminRole(mergedProfile.role)) {
        const matchedUuid = await this.lookupUuidByEmailFromDirectory(
          mergedProfile.email,
          token
        );
        if (matchedUuid) {
          mergedProfile.id = matchedUuid;
        }
      }

      if (typeof window !== "undefined") {
        localStorage.setItem(USER_DATA_KEY, JSON.stringify(mergedProfile));
        window.dispatchEvent(new Event("nana_auth_change"));
      }

      return {
        ...unwrapped,
        access_token: token,
        user: mergedProfile,
      };
    } catch {
      const loginUser = unwrapped?.user;
      const validId =
        pickFirstValidUuid(loginUser?.id, claims.id) || "";
      const fallbackIdentity: UserResponseDto = {
        id: validId,
        name:
          loginUser?.name ||
          claims.name ||
          credentials.email.split("@")[0] ||
          "Workspace User",
        email: loginUser?.email || claims.email || credentials.email,
        role: normalizeUserRole(loginUser?.role || claims.role || "USER"),
        createdAt: loginUser?.createdAt || new Date().toISOString(),
        updatedAt: loginUser?.updatedAt || new Date().toISOString(),
      };

      if (
        !isValidUuid(fallbackIdentity.id) &&
        isAdminRole(fallbackIdentity.role)
      ) {
        const matchedUuid = await this.lookupUuidByEmailFromDirectory(
          fallbackIdentity.email,
          token
        );
        if (matchedUuid) {
          fallbackIdentity.id = matchedUuid;
        }
      }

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

  async lookupUuidByEmailFromDirectory(
    email?: string,
    explicitToken?: string
  ): Promise<string | null> {
    if (!email) return null;
    try {
      const response = await apiClient.get<unknown>(
        "/user",
        explicitToken
          ? { headers: { Authorization: `Bearer ${explicitToken}` } }
          : undefined
      );
      const users = unwrapList<UserResponseDto>(response.data);
      return findUuidByEmail(email, users);
    } catch {
      return null;
    }
  },

  async getProfile(): Promise<UserResponseDto | null> {
    const token = this.getToken();
    const claims = token ? decodeJwtClaims(token) : null;

    try {
      const response = await apiClient.get<unknown>("/user/me");
      const profile = unwrapProfilePayload(response.data);
      if (profile) {
        const validId =
          pickFirstValidUuid(profile.id, claims?.id) || "";
        const normalizedProfile: UserResponseDto = {
          ...profile,
          id: validId,
          email: profile.email || claims?.email || "",
          name:
            profile.name ||
            claims?.name ||
            profile.email?.split("@")[0] ||
            "Workspace User",
          role: normalizeUserRole(profile.role || claims?.role),
        };
        if (typeof window !== "undefined") {
          localStorage.setItem(
            USER_DATA_KEY,
            JSON.stringify(normalizedProfile)
          );
        }
        return normalizedProfile;
      }
      return null;
    } catch {
      const stored = this.getStoredUser();
      if (stored) {
        if (!isValidUuid(stored.id) && claims?.id && isValidUuid(claims.id)) {
          const patched = { ...stored, id: claims.id };
          if (typeof window !== "undefined") {
            localStorage.setItem(USER_DATA_KEY, JSON.stringify(patched));
          }
          return patched;
        }
        return stored;
      }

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

  /**
   * Synchronously resolves a valid UUID for the current user from auth state,
   * JWT token claims (`sub` / `id`), or a provided users directory by email.
   */
  getValidUserUuidFromSession(
    user?: UserResponseDto | null,
    knownUsers?: UserResponseDto[]
  ): string | null {
    const stored = this.getStoredUser();
    const token = this.getToken();
    const claims = token ? decodeJwtClaims(token) : null;

    const directUuid = pickFirstValidUuid(
      user?.id,
      stored?.id,
      claims?.id
    );
    if (directUuid) return directUuid;

    const email = user?.email || stored?.email || claims?.email;
    return findUuidByEmail(email, knownUsers);
  },

  /**
   * Resolves the current logged-in user's valid UUID with full async fallbacks:
   * 1) Auth user / stored user / JWT `sub` or `id`
   * 2) Fresh `GET /user/me`
   * 3) Email match against `knownUsers` or `GET /user` directory
   */
  async resolveCurrentUserUuid(
    knownUsers?: UserResponseDto[]
  ): Promise<string | null> {
    const syncUuid = this.getValidUserUuidFromSession(undefined, knownUsers);
    if (syncUuid) return syncUuid;

    const profile = await this.getProfile();
    if (profile && isValidUuid(profile.id)) {
      return profile.id.trim();
    }

    const token = this.getToken();
    const claims = token ? decodeJwtClaims(token) : null;
    const email =
      profile?.email || this.getStoredUser()?.email || claims?.email;

    const fromKnown = findUuidByEmail(email, knownUsers);
    if (fromKnown) {
      this.cacheResolvedUuid(fromKnown);
      return fromKnown;
    }

    const fromDirectory = await this.lookupUuidByEmailFromDirectory(email);
    if (fromDirectory) {
      this.cacheResolvedUuid(fromDirectory);
      return fromDirectory;
    }

    return null;
  },

  cacheResolvedUuid(uuid: string): void {
    if (typeof window === "undefined" || !isValidUuid(uuid)) return;
    const stored = this.getStoredUser();
    if (stored) {
      localStorage.setItem(
        USER_DATA_KEY,
        JSON.stringify({ ...stored, id: uuid.trim() })
      );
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

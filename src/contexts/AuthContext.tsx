"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { authService } from "@/services/authService";
import { AuthResponse, LoginDto, UserResponseDto } from "@/types/api.types";
import { extractErrorMessage } from "@/utils/apiHelpers";

interface AuthContextValue {
  user: UserResponseDto | null;
  isAuthenticated: boolean;
  mounted: boolean;
  loading: boolean;
  error: string | null;
  login: (credentials: LoginDto) => Promise<AuthResponse>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<UserResponseDto | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const checkingRef = useRef(false);

  const checkAuthState = useCallback(async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;

    try {
      const hasToken = authService.isAuthenticated();
      if (!hasToken) {
        setUser(null);
        setIsAuthenticated(false);
        return;
      }

      const cached = authService.getStoredUser();
      setIsAuthenticated(true);
      if (cached) {
        setUser(cached);
      }

      const profile = await authService.getProfile();
      if (!authService.isAuthenticated()) {
        setUser(null);
        setIsAuthenticated(false);
        return;
      }
      if (profile) {
        setUser(profile);
      }
    } catch {
      if (!authService.isAuthenticated()) {
        setUser(null);
        setIsAuthenticated(false);
      }
    } finally {
      checkingRef.current = false;
      setMounted(true);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const init = async () => {
      if (!active) return;
      await checkAuthState();
    };
    void init();

    const handleAuthChange = () => {
      void checkAuthState();
    };

    const handleUnauthorized = () => {
      setUser(null);
      setIsAuthenticated(false);
      setLoading(false);
    };

    window.addEventListener("nana_auth_change", handleAuthChange);
    window.addEventListener("nana_auth_unauthorized", handleUnauthorized);
    window.addEventListener("storage", handleAuthChange);

    return () => {
      active = false;
      window.removeEventListener("nana_auth_change", handleAuthChange);
      window.removeEventListener("nana_auth_unauthorized", handleUnauthorized);
      window.removeEventListener("storage", handleAuthChange);
    };
  }, [checkAuthState]);

  const login = useCallback(async (credentials: LoginDto) => {
    setLoading(true);
    setError(null);
    try {
      const result = await authService.login(credentials);
      setIsAuthenticated(true);
      if (result.user) {
        setUser(result.user);
      }
      return result;
    } catch (err: unknown) {
      const errorString = extractErrorMessage(
        err,
        "Invalid email or password. Please verify your credentials."
      );
      setError(errorString);
      throw new Error(errorString);
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    authService.logout();
    setUser(null);
    setIsAuthenticated(false);
    router.replace("/login");
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated,
      mounted,
      loading,
      error,
      login,
      logout,
      refreshUser: checkAuthState,
    }),
    [user, isAuthenticated, mounted, loading, error, login, logout, checkAuthState]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

import { UserResponseDto } from "@/types/api.types";

/**
 * Converts a string to clean Title Case (e.g., "yeabsira eskinder" -> "Yeabsira Eskinder").
 */
export function toTitleCase(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Checks whether a candidate name is actually an email address or an email local-part handle.
 */
export function isEmailOrHandle(
  candidate: string | undefined | null,
  email?: string | null
): boolean {
  if (!candidate) return true;
  const trimmed = candidate.trim();
  if (!trimmed) return true;
  if (trimmed.includes("@")) return true;
  if (email) {
    const localPart = email.trim().split("@")[0]?.toLowerCase();
    if (localPart && trimmed.toLowerCase() === localPart) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts a clean, Title-Cased Full Name from a user object.
 * Never falls back to email prefix slicing.
 */
export function resolveUserFullName(
  user?: Partial<UserResponseDto> | Record<string, unknown> | null
): string {
  if (!user || typeof user !== "object") return "";
  const record = user as Record<string, unknown>;
  const email = typeof record.email === "string" ? record.email : undefined;

  const first =
    typeof record.firstName === "string" ? record.firstName.trim() : "";
  const last =
    typeof record.lastName === "string" ? record.lastName.trim() : "";
  const combinedFirstLast = [first, last].filter(Boolean).join(" ");

  const candidates = [
    typeof record.fullName === "string" ? record.fullName : "",
    typeof record.name === "string" ? record.name : "",
    combinedFirstLast,
  ];

  for (const raw of candidates) {
    const trimmed = raw.trim();
    if (trimmed && !isEmailOrHandle(trimmed, email)) {
      return toTitleCase(trimmed);
    }
  }

  return "";
}

/**
 * Extracts the user's Title-Cased First Name for greeting headlines.
 * Returns "" if no real name is present (never slices email).
 */
export function resolveUserFirstName(
  user?: Partial<UserResponseDto> | Record<string, unknown> | null
): string {
  const fullName = resolveUserFullName(user);
  if (!fullName) return "";
  return fullName.split(/\s+/)[0] || "";
}

/**
 * Extracts clean 2-letter initials from the user's real name (or "NC" fallback).
 */
export function resolveUserInitials(
  user?: Partial<UserResponseDto> | Record<string, unknown> | null
): string {
  const fullName = resolveUserFullName(user);
  if (!fullName) return "NC";
  const parts = fullName.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

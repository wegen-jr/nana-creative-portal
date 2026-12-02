import { AxiosError } from "axios";

/**
 * Safely unwraps list payloads whether the backend returns a raw array
 * or a wrapped envelope such as { data: [...] }, { items: [...] }, or { results: [...] }.
 */
export function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) {
    return payload as T[];
  }
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    const candidateKeys = ["data", "items", "results", "records", "rows"];
    for (const key of candidateKeys) {
      const candidate = obj[key];
      if (Array.isArray(candidate)) {
        return candidate as T[];
      }
      if (candidate && typeof candidate === "object") {
        const nested = candidate as Record<string, unknown>;
        for (const innerKey of candidateKeys) {
          if (Array.isArray(nested[innerKey])) {
            return nested[innerKey] as T[];
          }
        }
      }
    }
  }
  return [];
}

/**
 * Safely unwraps single-item payloads whether returned directly or wrapped in { data: T }.
 */
export function unwrapItem<T>(payload: unknown): T {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const obj = payload as Record<string, unknown>;
    if ("data" in obj && obj.data !== undefined && obj.data !== null) {
      return obj.data as T;
    }
  }
  return payload as T;
}

/**
 * Safely coerces numbers, numeric strings (such as decimal fields), or nullish values.
 */
export function safeNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === "string") {
    const cleaned = value.trim();
    if (!cleaned) return fallback;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

/**
 * Safely converts an unknown value to a string with a clean fallback.
 */
export function safeString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return fallback;
}

/**
 * Safely formats a date string or timestamp without throwing or printing "Invalid Date".
 */
export function safeDate(
  value: unknown,
  options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
  },
  fallback = "—"
): string {
  if (!value) return fallback;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString(undefined, options);
}

/**
 * Safely formats a date & time string without throwing or printing "Invalid Date".
 */
export function safeDateTime(value: unknown, fallback = "—"): string {
  if (!value) return fallback;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Checks whether a cloud or signed URL points to an image asset, ignoring query strings.
 */
export function isImageUrl(url: unknown): boolean {
  if (typeof url !== "string" || !url.trim()) return false;
  return /\.(png|jpe?g|webp|svg|gif|avif)(\?|$|#)/i.test(url.trim());
}

/**
 * Extracts a settled Promise value or returns the provided fallback.
 */
export function settledValue<T>(
  result: PromiseSettledResult<T>,
  fallback: T
): T {
  return result.status === "fulfilled" ? result.value : fallback;
}

/**
 * Executes async work over items in controlled parallel batches using Promise.allSettled.
 */
export async function runBatched<T, R>(
  items: T[],
  worker: (item: T) => Promise<R>,
  batchSize = 5
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const chunkResults = await Promise.allSettled(chunk.map(worker));
    results.push(...chunkResults);
  }
  return results;
}

/**
 * Translates Axios, network, timeout, and API validation errors into clear user-facing copy.
 */
export function extractErrorMessage(
  err: unknown,
  fallback = "Unable to complete the request. Please try again."
): string {
  if (!err) return fallback;

  const axiosErr = err as AxiosError<{
    message?: string | string[];
    error?: string;
  }>;

  if (axiosErr.code === "ECONNABORTED") {
    return "The server took too long to respond while waking up. Please retry in a moment.";
  }

  if (axiosErr.message === "Network Error" && !axiosErr.response) {
    return "Unable to reach the server. Please check your connection and try again.";
  }

  const responseData = axiosErr.response?.data;
  const rawMessage = responseData?.message ?? responseData?.error;

  if (Array.isArray(rawMessage) && rawMessage.length > 0) {
    return rawMessage.map(String).join(", ");
  }
  if (typeof rawMessage === "string" && rawMessage.trim()) {
    return rawMessage.trim();
  }

  const status = axiosErr.response?.status;
  if (status === 401) {
    return "Your session has expired or credentials are invalid.";
  }
  if (status === 403) {
    return "You do not have permission to perform this action.";
  }
  if (status === 404) {
    return "The requested record could not be found.";
  }
  if (status === 409) {
    return "A conflicting record already exists.";
  }
  if (status && status >= 500) {
    return "The server encountered a temporary issue. Please try again shortly.";
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return fallback;
}

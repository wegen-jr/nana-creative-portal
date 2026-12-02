"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { extractErrorMessage } from "@/utils/apiHelpers";

interface UseFetchDataOptions<T> {
  initialData?: T;
  autoFetch?: boolean;
}

export function useFetchData<T>(
  fetchFn: () => Promise<T>,
  options: UseFetchDataOptions<T> = {}
) {
  const { initialData, autoFetch = true } = options;
  const [data, setData] = useState<T | undefined>(initialData);
  const [loading, setLoading] = useState<boolean>(autoFetch);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const execute = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchFn();
      if (mountedRef.current) {
        setData(result);
      }
      return result;
    } catch (err: unknown) {
      const errorMessage = extractErrorMessage(
        err,
        "An unexpected error occurred while loading data."
      );
      if (mountedRef.current) {
        setError(errorMessage);
      }
      return undefined;
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [fetchFn]);

  useEffect(() => {
    mountedRef.current = true;
    if (autoFetch) {
      void Promise.resolve().then(() => {
        if (mountedRef.current) {
          void execute();
        }
      });
    }
    return () => {
      mountedRef.current = false;
    };
  }, [execute, autoFetch]);

  return {
    data,
    loading,
    error,
    refetch: execute,
    setData,
  };
}

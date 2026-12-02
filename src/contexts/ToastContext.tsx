"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { extractErrorMessage } from "@/utils/apiHelpers";

export type ToastType = "success" | "error" | "info";

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType, _statusCode?: number) => void;
  success: (message: string, _statusCode?: number) => void;
  error: (message: string, _statusCode?: number) => void;
  info: (message: string) => void;
  handleApiError: (err: unknown) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = "info", _statusCode?: number) => {
      void _statusCode;
      const id =
        "toast-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
      const newToast: ToastItem = { id, type, message };
      setToasts((prev) => [...prev.slice(-4), newToast]);

      setTimeout(() => {
        removeToast(id);
      }, 4500);
    },
    [removeToast]
  );

  const success = useCallback(
    (message: string, _statusCode?: number) => {
      showToast(message, "success", _statusCode);
    },
    [showToast]
  );

  const error = useCallback(
    (message: string, _statusCode?: number) => {
      showToast(message, "error", _statusCode);
    },
    [showToast]
  );

  const info = useCallback(
    (message: string) => {
      showToast(message, "info");
    },
    [showToast]
  );

  const handleApiError = useCallback(
    (err: unknown) => {
      showToast(extractErrorMessage(err), "error");
    },
    [showToast]
  );

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, success, error, info, handleApiError }),
    [showToast, success, error, info, handleApiError]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Floating Toast Notification Container */}
      <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-6 sm:right-6 z-50 flex flex-col gap-2.5 sm:max-w-sm sm:w-full pointer-events-none">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className={`pointer-events-auto flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl shadow-2xl backdrop-blur-xl border transition-all ${
                toast.type === "success"
                  ? "bg-white/95 dark:bg-[#1B263B]/95 border-[#8CC63F]/50 text-[#1B263B] dark:text-[#F7F9F8]"
                  : toast.type === "error"
                  ? "bg-white/95 dark:bg-[#1B263B]/95 border-red-500/50 text-[#1B263B] dark:text-[#F7F9F8]"
                  : "bg-white/95 dark:bg-[#1B263B]/95 border-[#0B3B24]/30 dark:border-white/20 text-[#1B263B] dark:text-[#F7F9F8]"
              }`}
            >
              {/* Icon */}
              <div className="shrink-0">
                {toast.type === "success" && (
                  <CheckCircle2 className="w-5 h-5 text-[#8CC63F]" />
                )}
                {toast.type === "error" && (
                  <AlertCircle className="w-5 h-5 text-red-500" />
                )}
                {toast.type === "info" && (
                  <Info className="w-5 h-5 text-[#8CC63F]" />
                )}
              </div>

              {/* Message */}
              <div className="flex-1 min-w-0 pr-1">
                <p className="text-xs font-semibold leading-relaxed break-words">
                  {toast.message}
                </p>
              </div>

              {/* Dismiss button */}
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-white transition-colors cursor-pointer"
                aria-label="Close notification"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

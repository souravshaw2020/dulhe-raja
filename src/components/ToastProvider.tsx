"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import styles from "./ToastProvider.module.css";

export type ToastVariant = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface ToastHelpers {
  success: (message: string, durationMs?: number) => void;
  error: (message: string, durationMs?: number) => void;
  info: (message: string, durationMs?: number) => void;
  warning: (message: string, durationMs?: number) => void;
}

interface ToastContextValue {
  toast: ToastHelpers;
  addToast: (
    message: string,
    variant?: ToastVariant,
    durationMs?: number,
  ) => void;
  dismissToast: (id: number) => void;
}

const VARIANT_LABELS: Record<ToastVariant, string> = {
  success: "Success",
  error: "Error",
  warning: "Notice",
  info: "Update",
};

const MAX_VISIBLE_TOASTS = 5;
const DEFAULT_DURATION_MS = 4000;

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const dismissToast = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (
      message: string,
      variant: ToastVariant = "info",
      durationMs: number = DEFAULT_DURATION_MS,
    ) => {
      const trimmed = message.trim();
      if (!trimmed) return;

      const id = nextIdRef.current++;
      setToasts((prev) => {
        const next = [...prev, { id, message: trimmed, variant }];
        return next.length > MAX_VISIBLE_TOASTS
          ? next.slice(next.length - MAX_VISIBLE_TOASTS)
          : next;
      });

      if (durationMs > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const toast = useMemo<ToastHelpers>(
    () => ({
      success: (message, durationMs) =>
        addToast(message, "success", durationMs ?? DEFAULT_DURATION_MS),
      error: (message, durationMs) =>
        addToast(message, "error", durationMs ?? 5500),
      info: (message, durationMs) =>
        addToast(message, "info", durationMs ?? DEFAULT_DURATION_MS),
      warning: (message, durationMs) =>
        addToast(message, "warning", durationMs ?? 5000),
    }),
    [addToast],
  );

  const value = useMemo<ToastContextValue>(
    () => ({ toast, addToast, dismissToast }),
    [toast, addToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className={styles.viewport} aria-live="polite" aria-atomic="false">
        {toasts.map((item) => (
          <div
            key={item.id}
            role={item.variant === "error" ? "alert" : "status"}
            className={`${styles.toast} ${styles[item.variant]}`}
          >
            <div className={styles.body}>
              <span className={styles.label}>
                {VARIANT_LABELS[item.variant]}
              </span>
              <span className={styles.message}>{item.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              className={styles.closeBtn}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}

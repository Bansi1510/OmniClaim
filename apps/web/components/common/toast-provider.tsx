'use client';

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, Loader2, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  durationMs: number;
}

interface ToastContextType {
  showSuccess: (message: string, durationMs?: number) => string;
  showError: (message: string, durationMs?: number) => string;
  showWarning: (message: string, durationMs?: number) => string;
  showInfo: (message: string, durationMs?: number) => string;
  showLoading: (message: string) => string;
  updateToast: (id: string, type: ToastType, message: string, durationMs?: number) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 3500,
  info: 3500,
  warning: 5000,
  error: 7000,
  loading: 0,
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id: string, durationMs: number) => {
      const existing = timersRef.current.get(id);
      if (existing) clearTimeout(existing);
      if (durationMs > 0) {
        const timer = setTimeout(() => dismissToast(id), durationMs);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast],
  );

  const pushToast = useCallback(
    (type: ToastType, message: string, durationMs?: number): string => {
      const resolvedDuration = durationMs ?? DEFAULT_DURATIONS[type];
      let createdId = '';
      setToasts((prev) => {
        const duplicate = prev.find((t) => t.type === type && t.message === message);
        if (duplicate) {
          createdId = duplicate.id;
          return prev;
        }
        createdId = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        return [...prev.slice(-4), { id: createdId, type, message, durationMs: resolvedDuration }];
      });
      if (createdId && resolvedDuration > 0) {
        scheduleDismiss(createdId, resolvedDuration);
      }
      return createdId;
    },
    [scheduleDismiss],
  );

  const updateToast = useCallback(
    (id: string, type: ToastType, message: string, durationMs?: number) => {
      const resolvedDuration = durationMs ?? DEFAULT_DURATIONS[type];
      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, type, message, durationMs: resolvedDuration } : t)),
      );
      if (resolvedDuration > 0) {
        scheduleDismiss(id, resolvedDuration);
      }
    },
    [scheduleDismiss],
  );

  const value: ToastContextType = {
    showSuccess: (msg, ms) => pushToast('success', msg, ms),
    showError: (msg, ms) => pushToast('error', msg, ms),
    showWarning: (msg, ms) => pushToast('warning', msg, ms),
    showInfo: (msg, ms) => pushToast('info', msg, ms),
    showLoading: (msg) => pushToast('loading', msg, 0),
    updateToast,
    dismissToast,
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed top-4 right-4 z-[100] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => {
          const styles: Record<ToastType, string> = {
            success: 'border-emerald-500/40 bg-emerald-950/95 text-emerald-100',
            error: 'border-rose-500/40 bg-rose-950/95 text-rose-100',
            warning: 'border-amber-500/40 bg-amber-950/95 text-amber-100',
            info: 'border-sky-500/40 bg-sky-950/95 text-sky-100',
            loading: 'border-primary/40 bg-card/95 text-foreground',
          };
          const Icon =
            t.type === 'success'
              ? CheckCircle2
              : t.type === 'error'
                ? XCircle
                : t.type === 'warning'
                  ? AlertTriangle
                  : t.type === 'loading'
                    ? Loader2
                    : Info;

          return (
            <div
              key={t.id}
              role="alert"
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs shadow-2xl backdrop-blur transition-all ${styles[t.type]}`}
            >
              <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${t.type === 'loading' ? 'animate-spin text-primary' : ''}`} />
              <span className="flex-1 font-medium leading-relaxed">{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="opacity-70 hover:opacity-100 p-0.5"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextType {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

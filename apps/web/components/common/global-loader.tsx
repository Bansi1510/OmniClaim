'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

export function GlobalLoader({ message = 'Loading OmniClaim...' }: { message?: string }) {
  return (
    <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="mt-3 text-xs font-semibold text-foreground">{message}</p>
    </div>
  );
}

export function PageLoader({ message = 'Loading page...' }: { message?: string }) {
  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center p-8 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-primary" />
      <p className="mt-2.5 text-xs font-semibold text-muted-foreground">{message}</p>
    </div>
  );
}

export function SectionLoader({ message = 'Loading data...' }: { message?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card/60 p-6 text-xs font-medium text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin text-primary" />
      <span>{message}</span>
    </div>
  );
}

export function ButtonLoader({
  loading,
  loadingText = 'Processing...',
  children,
}: {
  loading: boolean;
  loadingText?: string;
  children: React.ReactNode;
}) {
  if (!loading) return <>{children}</>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
      <span>{loadingText}</span>
    </span>
  );
}

export function LoadingOverlay({
  active,
  message = 'Processing...',
  children,
}: {
  active: boolean;
  message?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      {children}
      {active && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-xl bg-background/70 backdrop-blur-[1px]">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <span className="mt-2 text-xs font-semibold text-foreground">{message}</span>
        </div>
      )}
    </div>
  );
}

export function UploadProgress({
  progress,
  label = 'Uploading...',
}: {
  progress: number | null;
  label?: string;
}) {
  return (
    <div className="space-y-1.5 rounded-lg border border-border bg-muted/40 p-2.5 text-xs">
      <div className="flex items-center justify-between font-semibold">
        <span className="flex items-center gap-1.5">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          {label}
        </span>
        {progress !== null && <span className="font-mono">{Math.min(100, Math.max(0, Math.round(progress)))}%</span>}
      </div>
      {progress !== null && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary transition-all duration-200"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
    </div>
  );
}

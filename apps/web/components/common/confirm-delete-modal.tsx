'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, ExternalLink, Trash2 } from 'lucide-react';
import { ButtonLoader } from '@/components/common/global-loader';

export interface DependencyErrorPayload {
  errorCode?: string;
  parentType?: string;
  parentName?: string;
  childType?: string;
  childCount?: number;
  childManagementPath?: string;
  message?: string;
}

export interface ConfirmDeleteModalProps {
  open: boolean;
  recordName: string;
  recordType?: string;
  message?: string;
  warningText?: string;
  loading?: boolean;
  dependencyError?: DependencyErrorPayload | null;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDeleteModal({
  open,
  recordName,
  recordType = 'Record',
  message,
  warningText,
  loading = false,
  dependencyError = null,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const isDependencyBlocked = Boolean(dependencyError?.errorCode === 'DEPENDENCY_EXISTS' || dependencyError?.message);

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4 text-xs">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isDependencyBlocked ? 'bg-amber-500/15 text-amber-500' : 'bg-rose-500/15 text-rose-500'
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 id="confirm-delete-title" className="text-base font-bold text-foreground">
              {isDependencyBlocked ? 'Cannot Delete This Record' : 'Confirm Deletion'}
            </h3>
            <p className="text-muted-foreground font-medium">
              {recordType}: <span className="font-bold text-foreground">{recordName}</span>
            </p>
          </div>
        </div>

        {isDependencyBlocked ? (
          <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-amber-900 dark:text-amber-200">
            <p className="whitespace-pre-line leading-relaxed font-medium">
              {dependencyError?.message ||
                'This record cannot be deleted because it is currently linked to other records. Please delete or reassign the related child records first.'}
            </p>
            {dependencyError?.childManagementPath && (
              <Link
                href={dependencyError.childManagementPath}
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
              >
                <span>Manage {dependencyError.childType || 'Dependent Records'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-2 text-muted-foreground leading-relaxed">
            <p>
              {message ||
                `Are you sure you want to delete this ${recordType.toLowerCase()}? This action cannot be undone. Please confirm that you want to continue.`}
            </p>
            {warningText && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-700 dark:text-rose-300 font-medium">
                {warningText}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded-lg border border-border px-4 py-2 font-semibold text-foreground hover:bg-muted transition disabled:opacity-50"
          >
            {isDependencyBlocked ? 'Close' : 'Cancel'}
          </button>
          {!isDependencyBlocked && (
            <button
              type="button"
              disabled={loading}
              onClick={onConfirm}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 transition disabled:opacity-50"
            >
              <ButtonLoader loading={loading} loadingText="Deleting...">
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </ButtonLoader>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

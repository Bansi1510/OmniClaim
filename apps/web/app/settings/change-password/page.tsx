'use client';

import React, { useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { apiRequest, setAccessToken } from '@/lib/api-client';
import { usePermissions } from '@/hooks/use-permissions';
import { useToast } from '@/components/common/toast-provider';
import { SuccessMessage } from '@omniclaim/shared-types';
import { Lock, ShieldCheck, KeyRound } from 'lucide-react';

export default function ChangePasswordPage() {
  const { username, clearMustChangePassword } = usePermissions();
  const { showSuccess, showError } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    const res = await apiRequest<{ success: boolean; message: string; accessToken?: string }>(
      'POST',
      '/api/v1/auth/change-password',
      {
        currentPassword,
        newPassword,
      }
    );
    setSaving(false);

    if (!res.ok) {
      const msg = res.error || 'Failed to update password.';
      setErrorMsg(msg);
      showError(msg);
      return;
    }

    if (res.data?.accessToken) {
      setAccessToken(res.data.accessToken);
    }
    clearMustChangePassword();
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    showSuccess(SuccessMessage.PASSWORD_CHANGED);
  };

  return (
    <RequirePageAccess permission="settings:change_password" title="Change Password">
      <div className="space-y-6">
        <Breadcrumb
          title="Change Password"
          items={[{ label: 'Settings', href: '/settings/theme-setup' }, { label: 'Change Password' }]}
        />

        <div className="max-w-xl rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3 border-b border-border pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Change Account Password</h1>
              <p className="text-xs text-muted-foreground">
                Rotate credentials for <span className="font-mono font-semibold text-foreground">@{username}</span>. Minimum 8 characters required.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-foreground">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                All active refresh tokens are rotated securely
              </span>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {saving ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </RequirePageAccess>
  );
}

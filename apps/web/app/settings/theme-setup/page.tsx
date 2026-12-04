'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { SuccessMessage } from '@omniclaim/shared-types';
import {
  DEFAULT_THEME_ID,
  THEME_REGISTRY,
  type ThemeId,
  applyThemeToDocument,
  resolveThemeId,
} from '@/lib/theme-registry';
import { Check, Palette, RotateCcw, Save } from 'lucide-react';

export default function ThemeSetupPage() {
  const { showSuccess, showError } = useToast();
  const [savedTheme, setSavedTheme] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const local = typeof window !== 'undefined' ? localStorage.getItem('omniclaim_theme') : null;
    const initial = resolveThemeId(local);
    setSavedTheme(initial);
    setSelectedTheme(initial);

    apiRequest<{ themeConfig?: { themeId?: string } }>('GET', '/api/v1/theme/preference').then((res) => {
      if (res.ok && res.data?.themeConfig?.themeId) {
        const remote = resolveThemeId(res.data.themeConfig.themeId);
        setSavedTheme(remote);
        setSelectedTheme(remote);
        applyThemeToDocument(remote);
      }
    });
  }, []);

  const handleSelectPreview = (id: ThemeId) => {
    setSelectedTheme(id);
    applyThemeToDocument(id);
  };

  const handleSaveTheme = async (targetId: ThemeId = selectedTheme) => {
    setSaving(true);
    const def = THEME_REGISTRY.find((t) => t.id === targetId);
    applyThemeToDocument(targetId);
    if (typeof window !== 'undefined') {
      localStorage.setItem('omniclaim_theme', targetId);
    }
    const res = await apiRequest('PUT', '/api/v1/theme/preference', {
      themeConfig: {
        themeId: targetId,
        darkMode: false,
        primaryColor: def?.swatches.primary || '#2563eb',
      },
    });
    setSaving(false);
    if (res.ok) {
      setSavedTheme(targetId);
      setSelectedTheme(targetId);
      showSuccess(SuccessMessage.THEME_SAVED);
    } else {
      showError('Failed to save theme preference.');
    }
  };

  return (
    <RequirePageAccess permission="settings:theme_setup" title="Theme Setup">
      <div className="space-y-6">
        <Breadcrumb
          title="Theme Setup"
          items={[{ label: 'Settings', href: '/settings/theme-setup' }, { label: 'Theme Setup' }]}
        />

        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-foreground">Portal Color &amp; Theme Setup</h1>
                <p className="text-xs text-muted-foreground">
                  Select a white-surface enterprise color palette used across buttons, menus, badges, and DevExtreme grids.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveTheme(DEFAULT_THEME_ID)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Default
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveTheme(selectedTheme)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Apply & Save Theme'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {THEME_REGISTRY.map((t) => {
              const isSelected = selectedTheme === t.id;
              const isSaved = savedTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectPreview(t.id)}
                  className={`flex flex-col gap-3 rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-primary ring-2 ring-primary/30 bg-card shadow-sm'
                      : 'border-border bg-card hover:border-primary/40 hover:bg-muted/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-foreground">{t.name}</span>
                      {isSaved && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                          Active
                        </span>
                      )}
                    </div>
                    {isSelected && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 rounded-lg border border-border bg-muted/20 p-1.5">
                    {t.palette.map((colorHex, idx) => (
                      <span
                        key={`${t.id}-card-swatch-${idx}`}
                        className="h-8 w-full rounded-md border border-black/5"
                        style={{ backgroundColor: colorHex }}
                      />
                    ))}
                  </div>

                  <p className="text-xs text-muted-foreground">{t.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </RequirePageAccess>
  );
}

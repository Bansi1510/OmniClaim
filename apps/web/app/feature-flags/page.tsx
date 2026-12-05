'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { RotateCcw, ToggleLeft } from 'lucide-react';

export default function FeatureFlagsPage() {
  const { showSuccess, showError } = useToast();
  const [flags, setFlags] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [f, h] = await Promise.all([
      apiRequest<any[]>('GET', '/api/v1/governance/feature-flags'),
      apiRequest<any[]>('GET', '/api/v1/governance/config-history'),
    ]);
    if (f.ok && Array.isArray(f.data)) setFlags(f.data);
    if (h.ok && Array.isArray(h.data)) setHistory(h.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const toggle = async (flag: any) => {
    const res = await apiRequest('POST', '/api/v1/governance/feature-flags', {
      key: flag.key,
      name: flag.name,
      description: flag.description,
      isEnabled: !flag.isEnabled,
      rolloutPercent: flag.rolloutPercent,
      environment: flag.environment,
    });
    if (!res.ok) return showError(res.error || 'Failed to update flag.');
    showSuccess(`Feature flag '${flag.key}' ${!flag.isEnabled ? 'enabled' : 'disabled'}.`);
    load();
  };

  const rollback = async (historyId: string) => {
    const res = await apiRequest('POST', `/api/v1/governance/config-rollback/${historyId}`);
    if (!res.ok) return showError(res.error || 'Rollback failed.');
    showSuccess('Configuration rolled back.');
    load();
  };

  const flagCols: GridColumn<any>[] = [
    { id: 'key', header: 'Key', accessor: (r) => r.key },
    { id: 'name', header: 'Name', accessor: (r) => r.name },
    { id: 'isEnabled', header: 'Enabled', accessor: (r) => (r.isEnabled ? 'Enabled' : 'Disabled') },
    { id: 'rolloutPercent', header: 'Rollout %', align: 'right', accessor: (r) => `${r.rolloutPercent}%` },
    { id: 'environment', header: 'Environment', accessor: (r) => r.environment },
  ];

  const histCols: GridColumn<any>[] = [
    { id: 'settingKey', header: 'Setting / Flag', accessor: (r) => r.settingKey },
    { id: 'previousValue', header: 'Previous', accessor: (r) => r.previousValue || '-' },
    { id: 'newValue', header: 'New', accessor: (r) => r.newValue },
    { id: 'createdAt', header: 'Timestamp', accessor: (r) => new Date(r.createdAt).toLocaleString() },
  ];

  return (
    <RequirePageAccess permission="governance:manage" title="Feature Flags & Configuration">
      <div className="space-y-6">
        <Breadcrumb title="Feature Flags" items={[{ label: 'Platform' }, { label: 'Feature Flags' }]} />
        <DataGrid
          title="Feature Flags"
          data={flags}
          columns={flagCols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) => [{ key: 'toggle', label: r.isEnabled ? 'Disable' : 'Enable', icon: ToggleLeft, tone: 'primary', onClick: () => toggle(r) }]}
        />
        <DataGrid
          title="Configuration Change History"
          data={history}
          columns={histCols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) => (r.previousValue ? [{ key: 'rollback', label: 'Rollback', icon: RotateCcw, tone: 'warning', onClick: () => rollback(r.id) }] : [])}
        />
      </div>
    </RequirePageAccess>
  );
}

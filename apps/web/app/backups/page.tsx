'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { DatabaseBackup } from 'lucide-react';

export default function BackupsPage() {
  const { showSuccess, showError } = useToast();
  const [backups, setBackups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const res = await apiRequest<any[]>('GET', '/api/v1/backups');
    if (res.ok && Array.isArray(res.data)) setBackups(res.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const runVerification = async () => {
    const res = await apiRequest('POST', '/api/v1/backups/run', { backupType: 'FULL' });
    if (!res.ok) return showError(res.error || 'Backup verification failed.');
    showSuccess('Backup integrity snapshot verified.');
    load();
  };

  const cols: GridColumn<any>[] = [
    { id: 'backupType', header: 'Type', accessor: (r) => r.backupType },
    { id: 'status', header: 'Status', accessor: (r) => r.status },
    { id: 'rpoTargetMinutes', header: 'RPO (m)', align: 'right', accessor: (r) => r.rpoTargetMinutes },
    { id: 'rtoTargetMinutes', header: 'RTO (m)', align: 'right', accessor: (r) => r.rtoTargetMinutes },
    { id: 'checksumSha256', header: 'SHA-256 Digest', accessor: (r) => (r.checksumSha256 || '').slice(0, 18) + '...' },
    { id: 'createdAt', header: 'Timestamp', accessor: (r) => new Date(r.createdAt).toLocaleString() },
  ];

  return (
    <RequirePageAccess permission="backups:manage" title="Backups & Disaster Recovery">
      <div className="space-y-6">
        <Breadcrumb title="Backups & DR" items={[{ label: 'Platform' }, { label: 'Backups' }]} />
        <div className="flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <DatabaseBackup className="h-5 w-5 text-primary" />
            <div>
              <h1 className="text-lg font-bold text-foreground">Backup &amp; Disaster Recovery</h1>
              <p className="text-xs text-muted-foreground">Target RPO: 15 minutes · Target RTO: 60 minutes · Checksum-verified snapshots</p>
            </div>
          </div>
          <button type="button" onClick={runVerification} className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground">
            Run Backup Verification
          </button>
        </div>
        <DataGrid title="Backup Verification Log" data={backups} columns={cols} rowKey={(r) => r.id} loading={loading} onRefresh={load} />
      </div>
    </RequirePageAccess>
  );
}

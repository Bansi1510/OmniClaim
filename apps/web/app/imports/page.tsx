'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { Upload } from 'lucide-react';

export default function BulkImportsPage() {
  const { showSuccess, showError } = useToast();
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [jsonText, setJsonText] = useState('[{"code":"GRG-DEMO-01","name":"Metro Auto Care","city":"Austin"}]');

  const load = async () => {
    setLoading(true);
    const res = await apiRequest<any[]>('GET', '/api/v1/imports');
    if (res.ok && Array.isArray(res.data)) setJobs(res.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const runImport = async (commit: boolean) => {
    let rows: any[] = [];
    try {
      rows = JSON.parse(jsonText);
    } catch {
      return showError('Invalid JSON array.');
    }
    const res = await apiRequest<any>('POST', '/api/v1/imports/run', {
      entityType: 'GARAGES',
      fileName: 'garages-batch.json',
      rows,
      commit,
    });
    if (!res.ok) return showError(res.error || 'Import failed.');
    showSuccess(commit ? `Committed ${res.data?.job?.successRows ?? 0} rows.` : `Validated ${res.data?.validCount ?? 0} rows.`);
    load();
  };

  const cols: GridColumn<any>[] = [
    { id: 'entityType', header: 'Entity', accessor: (r) => r.entityType },
    { id: 'fileName', header: 'File', accessor: (r) => r.fileName },
    { id: 'status', header: 'Status', accessor: (r) => r.status },
    { id: 'totalRows', header: 'Total', align: 'right', accessor: (r) => r.totalRows },
    { id: 'successRows', header: 'Imported', align: 'right', accessor: (r) => r.successRows },
    { id: 'errorRows', header: 'Errors', align: 'right', accessor: (r) => r.errorRows },
  ];

  return (
    <RequirePageAccess permission="imports:manage" title="Bulk Data Imports">
      <div className="space-y-6">
        <Breadcrumb title="Bulk Data Imports" items={[{ label: 'Operations' }, { label: 'Imports' }]} />
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Upload className="h-4 w-4 text-primary" />
            <span>Validate &amp; Import Garages Batch (JSON)</span>
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            rows={3}
            className="w-full rounded-lg border border-input bg-background p-3 font-mono text-xs"
          />
          <div className="flex gap-2">
            <button type="button" onClick={() => runImport(false)} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted">
              Validate Only
            </button>
            <button type="button" onClick={() => runImport(true)} className="rounded-lg bg-primary px-4 py-1.5 text-xs font-bold text-primary-foreground">
              Validate &amp; Commit
            </button>
          </div>
        </div>
        <DataGrid title="Import Job History" data={jobs} columns={cols} rowKey={(r) => r.id} loading={loading} onRefresh={load} />
      </div>
    </RequirePageAccess>
  );
}

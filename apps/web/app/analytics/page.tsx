'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { BarChart3, Download } from 'lucide-react';

export default function AnalyticsPage() {
  const { showSuccess, showError } = useToast();
  const [data, setData] = useState<any>(null);
  const [exports, setExports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = async () => {
    setLoading(true);
    const [dashRes, expRes] = await Promise.all([
      apiRequest<any>('GET', '/api/v1/analytics/dashboard'),
      apiRequest<any[]>('GET', '/api/v1/analytics/exports'),
    ]);
    if (dashRes.ok && dashRes.data) setData(dashRes.data);
    if (expRes.ok && Array.isArray(expRes.data)) setExports(expRes.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleExport = async (reportType: string, format: 'CSV' | 'XLSX' | 'PDF') => {
    setExporting(true);
    const res = await apiRequest<any>('POST', '/api/v1/analytics/exports', { reportType, format });
    setExporting(false);
    if (!res.ok) {
      showError(res.error || 'Export failed.');
      return;
    }
    const rows = res.data?.rows || [];
    if (format === 'CSV' && rows.length > 0) {
      const headers = Object.keys(rows[0]);
      const csv = [headers.join(','), ...rows.map((r: any) => headers.map((h) => JSON.stringify(r[h] ?? '')).join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportType.toLowerCase()}-report.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
    showSuccess(`Generated ${reportType} (${format}) export job.`);
    load();
  };

  const k = data?.kpis || {};
  const exportCols: GridColumn<any>[] = [
    { id: 'reportType', header: 'Report Type', accessor: (r) => r.reportType },
    { id: 'format', header: 'Format', accessor: (r) => r.format },
    { id: 'rowCount', header: 'Rows', align: 'right', accessor: (r) => r.rowCount },
    { id: 'status', header: 'Status', accessor: (r) => r.status },
    { id: 'fileKey', header: 'File Key', accessor: (r) => r.fileKey },
    { id: 'createdAt', header: 'Created', accessor: (r) => new Date(r.createdAt).toLocaleString() },
  ];

  return (
    <RequirePageAccess permission="analytics:read" title="Analytics & Reporting">
      <div className="space-y-6">
        <Breadcrumb title="Analytics & Reporting" items={[{ label: 'Operations' }, { label: 'Analytics' }]} />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Enterprise Analytics &amp; Reporting</h1>
              <p className="text-xs text-muted-foreground">Live policy, claim, financial, fraud, and AI performance metrics</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(['CLAIMS', 'POLICIES', 'FINANCIAL', 'FRAUD'] as const).map((rt) => (
              <button
                key={rt}
                type="button"
                disabled={exporting}
                onClick={() => handleExport(rt, 'CSV')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
              >
                <Download className="h-3.5 w-3.5 text-primary" />
                Export {rt} (CSV)
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Total Policies', val: k.totalPolicies ?? 0, sub: `${k.activePolicies ?? 0} active · ${k.expiredPolicies ?? 0} expired` },
            { label: 'Total Claims', val: k.totalClaims ?? 0, sub: `${k.settledClaims ?? 0} settled · ${k.rejectedClaims ?? 0} rejected` },
            { label: 'Premiums Collected', val: `$${Number(k.totalPremiumsCollected ?? 0).toLocaleString()}`, sub: `${k.failedPaymentsCount ?? 0} failed payments` },
            { label: 'Claim Payouts', val: `$${Number(k.totalClaimPayouts ?? 0).toLocaleString()}`, sub: `Approval ${k.approvalRatio ?? 0}%` },
          ].map((card) => (
            <div key={card.label} className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="text-xs font-medium text-muted-foreground">{card.label}</div>
              <div className="mt-1 text-2xl font-bold text-foreground">{card.val}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">{card.sub}</div>
            </div>
          ))}
        </div>

        <DataGrid
          title="Export Job Audit History"
          data={exports}
          columns={exportCols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          exportFileName="analytics-export-history"
        />
      </div>
    </RequirePageAccess>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { CheckCircle2, ShieldAlert } from 'lucide-react';

export default function FraudInvestigationsPage() {
  const { showSuccess, showError } = useToast();
  const [cases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const res = await apiRequest<any[]>('GET', '/api/v1/fraud/investigations');
    if (res.ok && Array.isArray(res.data)) setCases(res.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const decide = async (id: string, humanDecision: 'CONFIRMED_FRAUD' | 'CLEARED') => {
    const res = await apiRequest('POST', `/api/v1/fraud/investigations/${id}/decide`, {
      humanDecision,
      overrideReason: `SIU Reviewer decision: ${humanDecision}`,
    });
    if (!res.ok) return showError(res.error || 'Decision failed.');
    showSuccess(`Case updated: ${humanDecision}`);
    load();
  };

  const cols: GridColumn<any>[] = [
    { id: 'caseNumber', header: 'Case #', accessor: (r) => r.caseNumber },
    { id: 'claimId', header: 'Claim ID', accessor: (r) => r.claimId },
    { id: 'status', header: 'Status', accessor: (r) => r.status },
    { id: 'humanDecision', header: 'Human Decision', accessor: (r) => r.humanDecision || 'Pending' },
    { id: 'findings', header: 'Findings', accessor: (r) => r.findings || '' },
  ];

  return (
    <RequirePageAccess permission="fraud:investigate" title="Fraud Investigations">
      <div className="space-y-6">
        <Breadcrumb title="Fraud Investigations" items={[{ label: 'Operations' }, { label: 'Fraud Investigations' }]} />
        <DataGrid
          title="SIU Fraud Investigation Cases"
          data={cases}
          columns={cols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) =>
            r.status === 'OPEN' || r.status === 'IN_REVIEW'
              ? [
                  { key: 'confirm', label: 'Confirm Fraud', icon: ShieldAlert, tone: 'danger', onClick: () => decide(r.id, 'CONFIRMED_FRAUD') },
                  { key: 'clear', label: 'Clear Case', icon: CheckCircle2, tone: 'success', onClick: () => decide(r.id, 'CLEARED') },
                ]
              : []
          }
        />
      </div>
    </RequirePageAccess>
  );
}

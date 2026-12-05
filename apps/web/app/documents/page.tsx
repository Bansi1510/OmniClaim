'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { CheckCircle2, XCircle } from 'lucide-react';

export default function DocumentsPage() {
  const { showSuccess, showError } = useToast();
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const res = await apiRequest<any[]>('GET', '/api/v1/documents');
    if (res.ok && Array.isArray(res.data)) setDocs(res.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const verifyDoc = async (id: string, status: 'VERIFIED' | 'REJECTED') => {
    const res = await apiRequest('POST', `/api/v1/documents/${id}/verify`, {
      status,
      rejectionReason: status === 'REJECTED' ? 'Rejected during document audit' : undefined,
    });
    if (!res.ok) return showError(res.error || 'Verification update failed.');
    showSuccess(`Document marked ${status}.`);
    load();
  };

  const cols: GridColumn<any>[] = [
    { id: 'title', header: 'Document Title', accessor: (r) => r.title },
    { id: 'category', header: 'Category', accessor: (r) => r.category },
    { id: 'entity', header: 'Linked Entity', accessor: (r) => `${r.entityType}: ${r.entityId}` },
    { id: 'currentVersion', header: 'Version', align: 'center', accessor: (r) => `v${r.currentVersion}` },
    { id: 'status', header: 'Status', accessor: (r) => r.status },
  ];

  return (
    <RequirePageAccess permission="documents:read" title="Document Vault">
      <div className="space-y-6">
        <Breadcrumb title="Document Vault" items={[{ label: 'Operations' }, { label: 'Documents' }]} />
        <DataGrid
          title="Versioned Managed Documents"
          data={docs}
          columns={cols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) =>
            r.status === 'PENDING'
              ? [
                  { key: 'verify', label: 'Verify', icon: CheckCircle2, tone: 'success', onClick: () => verifyDoc(r.id, 'VERIFIED') },
                  { key: 'reject', label: 'Reject', icon: XCircle, tone: 'danger', onClick: () => verifyDoc(r.id, 'REJECTED') },
                ]
              : []
          }
        />
      </div>
    </RequirePageAccess>
  );
}

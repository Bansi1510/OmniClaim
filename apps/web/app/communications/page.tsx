'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { RefreshCw } from 'lucide-react';

export default function CommunicationsPage() {
  const { showSuccess, showError } = useToast();
  const [templates, setTemplates] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [t, d] = await Promise.all([
      apiRequest<any[]>('GET', '/api/v1/communications/templates'),
      apiRequest<any[]>('GET', '/api/v1/communications/deliveries'),
    ]);
    if (t.ok && Array.isArray(t.data)) setTemplates(t.data);
    if (d.ok && Array.isArray(d.data)) setDeliveries(d.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const retry = async (id: string) => {
    const res = await apiRequest('POST', `/api/v1/communications/deliveries/${id}/retry`);
    if (!res.ok) return showError(res.error || 'Retry failed.');
    showSuccess('Notification delivery retried.');
    load();
  };

  const tplCols: GridColumn<any>[] = [
    { id: 'eventKey', header: 'Event', accessor: (r) => r.eventKey },
    { id: 'channel', header: 'Channel', accessor: (r) => r.channel },
    { id: 'language', header: 'Language', accessor: (r) => r.language.toUpperCase() },
    { id: 'subject', header: 'Subject', accessor: (r) => r.subject },
    { id: 'isActive', header: 'Active', accessor: (r) => (r.isActive ? 'Yes' : 'No') },
  ];

  const delCols: GridColumn<any>[] = [
    { id: 'eventKey', header: 'Event', accessor: (r) => r.eventKey },
    { id: 'channel', header: 'Channel', accessor: (r) => r.channel },
    { id: 'status', header: 'Status', accessor: (r) => r.status },
    { id: 'attempts', header: 'Attempts', align: 'right', accessor: (r) => r.attempts },
    { id: 'createdAt', header: 'Timestamp', accessor: (r) => new Date(r.createdAt).toLocaleString() },
  ];

  return (
    <RequirePageAccess permission="communications:manage" title="Customer Communication Center">
      <div className="space-y-6">
        <Breadcrumb title="Communication Center" items={[{ label: 'Operations' }, { label: 'Communications' }]} />
        <DataGrid title="Multilingual Notification Templates (EN / GU / HI)" data={templates} columns={tplCols} rowKey={(r) => r.id} loading={loading} onRefresh={load} />
        <DataGrid
          title="Notification Delivery Log"
          data={deliveries}
          columns={delCols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) => [{ key: 'retry', label: 'Retry', icon: RefreshCw, tone: 'primary', onClick: () => retry(r.id) }]}
        />
      </div>
    </RequirePageAccess>
  );
}

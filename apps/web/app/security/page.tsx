'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { Ban } from 'lucide-react';

export default function SecurityMonitoringPage() {
  const { showSuccess, showError } = useToast();
  const [sessions, setSessions] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [s, e] = await Promise.all([
      apiRequest<any[]>('GET', '/api/v1/security/sessions'),
      apiRequest<any[]>('GET', '/api/v1/security/events'),
    ]);
    if (s.ok && Array.isArray(s.data)) setSessions(s.data);
    if (e.ok && Array.isArray(e.data)) setEvents(e.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const revoke = async (id: string) => {
    const res = await apiRequest('POST', `/api/v1/security/sessions/${id}/revoke`);
    if (!res.ok) return showError(res.error || 'Failed to revoke session.');
    showSuccess('Session revoked immediately.');
    load();
  };

  const sessionCols: GridColumn<any>[] = [
    { id: 'user', header: 'User', accessor: (r) => r.user?.username || r.userId },
    { id: 'ipAddress', header: 'IP Address', accessor: (r) => r.ipAddress || 'Unknown' },
    { id: 'userAgent', header: 'Client', accessor: (r) => (r.userAgent || '').slice(0, 48) },
    { id: 'expiresAt', header: 'Expires', accessor: (r) => new Date(r.expiresAt).toLocaleString() },
  ];

  const eventCols: GridColumn<any>[] = [
    { id: 'sequenceNumber', header: '#', align: 'right', accessor: (r) => r.sequenceNumber },
    { id: 'eventType', header: 'Event Type', accessor: (r) => r.eventType },
    { id: 'userId', header: 'User ID', accessor: (r) => r.userId || '-' },
    { id: 'ipAddress', header: 'IP', accessor: (r) => r.ipAddress || '-' },
    { id: 'createdAt', header: 'Timestamp', accessor: (r) => new Date(r.createdAt).toLocaleString() },
  ];

  return (
    <RequirePageAccess permission="security:sessions_read" title="Security & Session Monitoring">
      <div className="space-y-6">
        <Breadcrumb title="Security & Sessions" items={[{ label: 'Platform' }, { label: 'Security' }]} />
        <DataGrid
          title="Active User Sessions"
          data={sessions}
          columns={sessionCols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) => [{ key: 'revoke', label: 'Revoke', icon: Ban, tone: 'danger', onClick: () => revoke(r.id) }]}
        />
        <DataGrid title="Security Audit Events & Login History" data={events} columns={eventCols} rowKey={(r) => r.id} loading={loading} onRefresh={load} />
      </div>
    </RequirePageAccess>
  );
}

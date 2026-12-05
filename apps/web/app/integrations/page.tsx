'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { Ban, KeyRound, RefreshCw } from 'lucide-react';

export default function IntegrationsPage() {
  const { showSuccess, showError } = useToast();
  const [keys, setKeys] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [keyName, setKeyName] = useState('');
  const [newPlainKey, setNewPlainKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [k, w, d] = await Promise.all([
      apiRequest<any[]>('GET', '/api/v1/integrations/api-keys'),
      apiRequest<any[]>('GET', '/api/v1/integrations/webhooks'),
      apiRequest<any[]>('GET', '/api/v1/integrations/webhooks/deliveries'),
    ]);
    if (k.ok && Array.isArray(k.data)) setKeys(k.data);
    if (w.ok && Array.isArray(w.data)) setWebhooks(w.data);
    if (d.ok && Array.isArray(d.data)) setDeliveries(d.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const createKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<any>('POST', '/api/v1/integrations/api-keys', {
      name: keyName,
      permissions: ['claims:read', 'policies:read'],
      rateLimitPerMin: 120,
    });
    if (!res.ok) return showError(res.error || 'Failed to create API key.');
    setKeyName('');
    setNewPlainKey(res.data?.plaintextKeyOnce || null);
    showSuccess('API key created. Copy the secret now—it will not be shown again.');
    load();
  };

  const revokeKey = async (id: string) => {
    const res = await apiRequest('POST', `/api/v1/integrations/api-keys/${id}/revoke`);
    if (!res.ok) return showError(res.error || 'Revocation failed.');
    showSuccess('API key revoked.');
    load();
  };

  const retryDelivery = async (id: string) => {
    const res = await apiRequest('POST', `/api/v1/integrations/webhooks/deliveries/${id}/retry`);
    if (!res.ok) return showError(res.error || 'Retry failed.');
    showSuccess('Webhook delivery retried.');
    load();
  };

  const keyCols: GridColumn<any>[] = [
    { id: 'name', header: 'Name', accessor: (r) => r.name },
    { id: 'keyPrefix', header: 'Prefix', accessor: (r) => r.keyPrefix },
    { id: 'rateLimitPerMin', header: 'Rate Limit/Min', align: 'right', accessor: (r) => r.rateLimitPerMin },
    { id: 'isActive', header: 'Status', accessor: (r) => (r.isActive ? 'Active' : 'Revoked') },
  ];

  const whCols: GridColumn<any>[] = [
    { id: 'name', header: 'Endpoint', accessor: (r) => r.name },
    { id: 'url', header: 'Destination URL', accessor: (r) => r.url },
    { id: 'maxRetries', header: 'Max Retries', align: 'right', accessor: (r) => r.maxRetries },
    { id: 'isActive', header: 'Active', accessor: (r) => (r.isActive ? 'Yes' : 'No') },
  ];

  const delCols: GridColumn<any>[] = [
    { id: 'eventType', header: 'Event', accessor: (r) => r.eventType },
    { id: 'status', header: 'Status', accessor: (r) => r.status },
    { id: 'attempts', header: 'Attempts', align: 'right', accessor: (r) => r.attempts },
    { id: 'responseStatus', header: 'HTTP', align: 'center', accessor: (r) => r.responseStatus ?? '-' },
  ];

  return (
    <RequirePageAccess permission="integrations:manage" title="API & Webhook Management">
      <div className="space-y-6">
        <Breadcrumb title="API & Webhooks" items={[{ label: 'Platform' }, { label: 'Integrations' }]} />

        <form onSubmit={createKey} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
          <KeyRound className="h-5 w-5 text-primary" />
          <input
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            required
            placeholder="New API key label..."
            className="h-9 w-64 rounded-lg border border-input bg-background px-3 text-xs"
          />
          <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground">
            Generate API Key
          </button>
          {newPlainKey && (
            <span className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-mono text-xs font-semibold text-foreground">
              Secret (shown once): {newPlainKey}
            </span>
          )}
        </form>

        <DataGrid
          title="API Keys (Hashed Storage)"
          data={keys}
          columns={keyCols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) => (r.isActive ? [{ key: 'revoke', label: 'Revoke', icon: Ban, tone: 'danger', onClick: () => revokeKey(r.id) }] : [])}
        />

        <DataGrid title="SSRF-Protected Outbound Webhooks" data={webhooks} columns={whCols} rowKey={(r) => r.id} loading={loading} onRefresh={load} />

        <DataGrid
          title="Webhook Deliveries"
          data={deliveries}
          columns={delCols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) => [{ key: 'retry', label: 'Retry', icon: RefreshCw, tone: 'primary', onClick: () => retryDelivery(r.id) }]}
        />
      </div>
    </RequirePageAccess>
  );
}

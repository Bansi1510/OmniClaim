'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { apiRequest } from '@/lib/api-client';
import { Activity, RefreshCw } from 'lucide-react';

export default function ObservabilityPage() {
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const res = await apiRequest<any>('GET', '/api/v1/observability/metrics');
    if (res.ok && res.data) setMetrics(res.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <RequirePageAccess permission="observability:read" title="System Observability">
      <div className="space-y-6">
        <Breadcrumb title="Observability" items={[{ label: 'Platform' }, { label: 'Observability' }]} />

        <div className="flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <Activity className="h-5 w-5 text-primary" />
            <div>
              <h1 className="text-lg font-bold text-foreground">System Observability &amp; Telemetry</h1>
              <p className="text-xs text-muted-foreground">Live PostgreSQL, Redis, AI Queue, Webhook, and Node.js runtime diagnostics</p>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-muted"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {metrics && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="text-xs text-muted-foreground">Postgres Latency</div>
              <div className="mt-1 text-2xl font-bold">{metrics.dependencies?.postgres?.latencyMs ?? '-'} ms</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="text-xs text-muted-foreground">Redis Mode</div>
              <div className="mt-1 text-2xl font-bold">{metrics.dependencies?.redis?.mode ?? '-'}</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="text-xs text-muted-foreground">Heap Used</div>
              <div className="mt-1 text-2xl font-bold">{metrics.process?.heapUsedMb ?? 0} MB</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <div className="text-xs text-muted-foreground">AI Dead-Letter Queue</div>
              <div className="mt-1 text-2xl font-bold">{metrics.queues?.aiDeadLetter ?? 0}</div>
            </div>
          </div>
        )}
      </div>
    </RequirePageAccess>
  );
}

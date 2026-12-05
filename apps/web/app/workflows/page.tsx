'use client';

import React, { useEffect, useState } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import { apiRequest } from '@/lib/api-client';
import { useToast } from '@/components/common/toast-provider';
import { CheckCircle2, GitBranch, Play, XCircle } from 'lucide-react';

export default function WorkflowsPage() {
  const { showSuccess, showError } = useToast();
  const [defs, setDefs] = useState<any[]>([]);
  const [execs, setExecs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [entityId, setEntityId] = useState('');

  const load = async () => {
    setLoading(true);
    const [d, e] = await Promise.all([
      apiRequest<any[]>('GET', '/api/v1/workflows/definitions'),
      apiRequest<any[]>('GET', '/api/v1/workflows/executions'),
    ]);
    if (d.ok && Array.isArray(d.data)) setDefs(d.data);
    if (e.ok && Array.isArray(e.data)) setExecs(e.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const createDef = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('POST', '/api/v1/workflows/definitions', {
      name,
      workflowType: 'CLAIM_APPROVAL',
      triggerEvent: 'CLAIM_SUBMITTED',
      stagesJson: [
        { stage: 1, name: 'Adjuster Review', roleSlug: 'CLAIMS_ADJUSTER' },
        { stage: 2, name: 'Finance Sign-Off', roleSlug: 'FINANCE_OFFICER' },
      ],
      slaHours: 24,
    });
    if (!res.ok) return showError(res.error || 'Failed to create workflow.');
    setName('');
    showSuccess('Workflow definition created.');
    load();
  };

  const trigger = async (workflowId: string) => {
    const id = entityId.trim() || `DEMO-${Date.now()}`;
    const res = await apiRequest('POST', '/api/v1/workflows/executions/trigger', {
      workflowId,
      entityType: 'CLAIM',
      entityId: id,
    });
    if (!res.ok) return showError(res.error || 'Trigger failed.');
    showSuccess('Workflow execution triggered.');
    load();
  };

  const advance = async (id: string, action: 'APPROVE' | 'REJECT' | 'ESCALATE') => {
    const res = await apiRequest('POST', `/api/v1/workflows/executions/${id}/action`, {
      action,
      reason: `${action} from Workflow Engine console`,
    });
    if (!res.ok) return showError(res.error || 'Transition failed.');
    showSuccess(`Workflow execution ${action}D.`);
    load();
  };

  const defCols: GridColumn<any>[] = [
    { id: 'name', header: 'Workflow Name', accessor: (r) => r.name },
    { id: 'workflowType', header: 'Type', accessor: (r) => r.workflowType },
    { id: 'triggerEvent', header: 'Trigger', accessor: (r) => r.triggerEvent },
    { id: 'slaHours', header: 'SLA (hrs)', align: 'right', accessor: (r) => r.slaHours },
    { id: 'isActive', header: 'Active', accessor: (r) => (r.isActive ? 'Yes' : 'No') },
  ];

  const execCols: GridColumn<any>[] = [
    { id: 'workflow', header: 'Workflow', accessor: (r) => r.workflow?.name || r.workflowId },
    { id: 'entityId', header: 'Entity', accessor: (r) => `${r.entityType}: ${r.entityId}` },
    { id: 'currentStage', header: 'Stage', align: 'center', accessor: (r) => r.currentStage },
    { id: 'assignedRoleSlug', header: 'Assigned Role', accessor: (r) => r.assignedRoleSlug },
    { id: 'status', header: 'Status', accessor: (r) => r.status },
  ];

  return (
    <RequirePageAccess permission="workflows:manage" title="Workflow Automation Engine">
      <div className="space-y-6">
        <Breadcrumb title="Workflow Engine" items={[{ label: 'Operations' }, { label: 'Workflows' }]} />

        <form onSubmit={createDef} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
          <GitBranch className="h-5 w-5 text-primary" />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="New workflow name..."
            className="h-9 w-64 rounded-lg border border-input bg-background px-3 text-xs"
          />
          <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground">
            Create Workflow
          </button>
          <input
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            placeholder="Optional Claim ID for test trigger..."
            className="ml-auto h-9 w-56 rounded-lg border border-input bg-background px-3 text-xs"
          />
        </form>

        <DataGrid
          title="Workflow Definitions"
          data={defs}
          columns={defCols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) => [
            { key: 'trigger', label: 'Trigger Run', icon: Play, tone: 'primary', onClick: () => trigger(r.id) },
          ]}
        />

        <DataGrid
          title="Workflow Executions"
          data={execs}
          columns={execCols}
          rowKey={(r) => r.id}
          loading={loading}
          onRefresh={load}
          actions={(r) =>
            ['RUNNING', 'ESCALATED'].includes(r.status)
              ? [
                  { key: 'approve', label: 'Approve Stage', icon: CheckCircle2, tone: 'success', onClick: () => advance(r.id, 'APPROVE') },
                  { key: 'reject', label: 'Reject', icon: XCircle, tone: 'danger', onClick: () => advance(r.id, 'REJECT') },
                ]
              : []
          }
        />
      </div>
    </RequirePageAccess>
  );
}

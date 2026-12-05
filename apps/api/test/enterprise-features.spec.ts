import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AnalyticsService } from '../src/modules/analytics/analytics.service';
import { WorkflowsService } from '../src/modules/workflows/workflows.service';
import { CommunicationsService } from '../src/modules/communications/communications.service';
import { IntegrationsService } from '../src/modules/integrations/integrations.service';
import { SecurityService } from '../src/modules/security/security.service';
import { BackupService } from '../src/modules/backup/backup.service';
import { EnterpriseOpsService } from '../src/modules/enterprise-ops/enterprise-ops.service';

describe('Enterprise Feature Expansion Suite', () => {
  const mockAudit = {
    recordActivity: jest.fn().mockResolvedValue(undefined),
    recordSecurityEvent: jest.fn().mockResolvedValue(undefined),
  } as any;

  beforeEach(() => jest.clearAllMocks());

  it('AnalyticsService computes KPIs and audits CSV export job', async () => {
    const prisma: any = {
      policy: { findMany: jest.fn().mockResolvedValue([{ id: 'p1', status: 'ACTIVE', isActive: true, endDate: new Date(Date.now() + 86400000), premiumAmount: 500, product: { name: 'Auto', category: { name: 'MOTOR' } } }]) },
      claim: { findMany: jest.fn().mockResolvedValue([{ id: 'c1', status: 'SETTLED', approvedPayout: 300, createdAt: new Date(Date.now() - 3600000), updatedAt: new Date(), settledAt: new Date() }]) },
      policyPayment: { findMany: jest.fn().mockResolvedValue([{ status: 'SUCCEEDED', amount: 500 }]) },
      fraudScorecard: { findMany: jest.fn().mockResolvedValue([{ riskTier: 'LOW', compositeScore: 10 }]) },
      aiProcessingJob: { findMany: jest.fn().mockResolvedValue([{ status: 'COMPLETED' }]) },
      aIDamageAssessment: { findMany: jest.fn().mockResolvedValue([{ confidence: 0.92, wasHumanEdited: false }]) },
      policyRenewal: { count: jest.fn().mockResolvedValue(1) },
      exportJob: { create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'exp-1', ...data })) },
    };

    const svc = new AnalyticsService(prisma, mockAudit);
    const dash = await svc.getDashboardAnalytics({});
    expect(dash.kpis.totalPolicies).toBe(1);
    expect(dash.kpis.settledClaims).toBe(1);
    expect(dash.kpis.totalPremiumsCollected).toBe(500);

    const exp = await svc.createExportJob('u-1', { reportType: 'CLAIMS', format: 'CSV' });
    expect(exp.job.id).toBe('exp-1');
    expect(mockAudit.recordActivity).toHaveBeenCalled();
  });

  it('WorkflowsService enforces idempotency and multi-stage approval transitions', async () => {
    const prisma: any = {
      workflowDefinition: { findUnique: jest.fn().mockResolvedValue({ id: 'wf-1', name: 'High Value', slaHours: 24, escalationRoleSlug: 'SUPER_ADMIN', isActive: true, stagesJson: [{ stage: 1, roleSlug: 'ADJUSTER' }, { stage: 2, roleSlug: 'FINANCE' }] }) },
      workflowExecution: {
        findUnique: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'ex-1', currentStage: 1, status: 'RUNNING', assignedRoleSlug: 'ADJUSTER', historyJson: [], workflow: { stagesJson: [{ stage: 1 }, { stage: 2 }], escalationRoleSlug: 'SUPER_ADMIN' } }),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'ex-1', ...data })),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'ex-1', ...data })),
      },
    };
    const svc = new WorkflowsService(prisma, mockAudit);
    const started = await svc.triggerExecution('u-1', { workflowId: 'wf-1', entityType: 'CLAIM', entityId: 'clm-1' });
    expect(started.deduplicated).toBe(false);

    const advanced = await svc.advanceExecution('u-1', 'ex-1', { action: 'APPROVE', reason: 'Verified' });
    expect(advanced.currentStage).toBe(2);
    expect(advanced.status).toBe('RUNNING');
  });

  it('CommunicationsService blocks sensitive template variables and renders multilingual templates', async () => {
    const prisma: any = {
      notificationTemplate: { findUnique: jest.fn().mockResolvedValue({ id: 'tpl-1', subject: 'Claim {{claimNumber}}', bodyTemplate: 'Hello {{claimNumber}}' }) },
      notificationDelivery: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'del-1', ...data })) },
      notification: { create: jest.fn().mockResolvedValue({ id: 'n-1' }) },
    };
    const svc = new CommunicationsService(prisma, mockAudit);

    await expect(
      svc.dispatchNotification('u-1', { recipientUserId: 'u-2', eventKey: 'CLAIM_SUBMITTED', channel: 'IN_APP', variables: { password: 'leak' } }),
    ).rejects.toThrow(BadRequestException);

    const sent = await svc.dispatchNotification('u-1', { recipientUserId: 'u-2', eventKey: 'CLAIM_SUBMITTED', channel: 'IN_APP', variables: { claimNumber: 'CLM-1' } });
    expect(sent.delivery.status).toBe('SENT');
  });

  it('IntegrationsService hashes API keys and blocks SSRF webhook URLs', async () => {
    const prisma: any = {
      apiKey: { create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'ak-1', ...data })) },
      webhookEndpoint: { create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'wh-1', ...data })) },
    };
    const svc = new IntegrationsService(prisma, mockAudit);
    const created = await svc.createApiKey('u-1', { name: 'Partner Key', permissions: ['claims:read'] });
    expect(created.plaintextKeyOnce).toMatch(/^oc_live_/);
    expect(prisma.apiKey.create.mock.calls[0][0].data.keyHash).not.toBe(created.plaintextKeyOnce);

    await expect(
      svc.createWebhook('u-1', { name: 'Local', url: 'http://127.0.0.1:4000/hook', events: ['*'] }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      svc.createWebhook('u-1', { name: 'Meta', url: 'http://169.254.169.254/latest/meta-data', events: ['*'] }),
    ).rejects.toThrow(BadRequestException);
    const okHook = await svc.createWebhook('u-1', {
      name: 'Partner',
      url: 'https://hooks.partner.example.com/events',
      events: ['claim.settled'],
    });
    expect(okHook.url).toContain('https://');
  });

  it('SecurityService prevents revoking another users session without admin rights', async () => {
    const prisma: any = {
      refreshToken: { findUnique: jest.fn().mockResolvedValue({ id: 'rt-1', userId: 'other-user', ipAddress: '1.2.3.4' }) },
    };
    const svc = new SecurityService(prisma, mockAudit);
    await expect(svc.revokeSession('u-1', 'rt-1', false)).rejects.toThrow(ForbiddenException);
  });

  it('BackupService computes SHA-256 manifest digest and logs RPO/RTO targets', async () => {
    const prisma: any = {
      policy: { count: jest.fn().mockResolvedValue(3) },
      claim: { count: jest.fn().mockResolvedValue(4) },
      ledgerJournalEntry: { count: jest.fn().mockResolvedValue(2) },
      systemActivityAuditLog: { count: jest.fn().mockResolvedValue(50) },
      backupExecution: { create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'bk-1', ...data })) },
    };
    const svc = new BackupService(prisma, mockAudit);
    const res = await svc.runBackupVerification('u-1', { backupType: 'FULL' });
    expect(res.status).toBe('VERIFIED');
    expect(res.checksumSha256).toHaveLength(64);
  });

  it('EnterpriseOpsService enforces permissions in Global Search and validates bulk import duplicates', async () => {
    const prisma: any = {
      claim: { findMany: jest.fn().mockResolvedValue([{ id: 'c1', claimNumber: 'CLM-100', status: 'SUBMITTED', incidentDescription: 'Bumper' }]) },
      policy: { findMany: jest.fn() },
      user: { findMany: jest.fn() },
      managedDocument: { findMany: jest.fn() },
      fraudInvestigation: { findMany: jest.fn() },
      importJob: { create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'imp-1', ...data })) },
    };
    const redis: any = { ping: jest.fn().mockResolvedValue({ ok: true, mode: 'REDIS' }) };
    const svc = new EnterpriseOpsService(prisma, mockAudit, redis);

    const searchRes = await svc.globalSearch('CLM', ['claims:read'], false);
    expect(searchRes.claims).toHaveLength(1);
    expect(prisma.user.findMany).not.toHaveBeenCalled();

    const imp = await svc.validateImport('u-1', {
      entityType: 'GARAGES',
      fileName: 'garages.json',
      rows: [
        { code: 'G1', name: 'Garage 1', city: 'NYC' },
        { code: 'G1', name: 'Garage 1 Dup', city: 'NYC' },
      ],
    });
    expect(imp.errors.length).toBeGreaterThan(0);
  });
});

import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import * as os from 'os';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class EnterpriseOpsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly redis: RedisService,
  ) {}

  async globalSearch(query: string, permissions: string[], isSuperAdmin: boolean) {
    const q = (query || '').trim();
    if (q.length < 2) return { claims: [], policies: [], users: [], documents: [], investigations: [] };

    const can = (perm: string) => isSuperAdmin || permissions.includes('*') || permissions.includes(perm);

    const [claims, policies, users, documents, investigations] = await Promise.all([
      can('claims:read')
        ? this.prisma.claim.findMany({
            where: {
              archivedAt: null,
              OR: [
                { claimNumber: { contains: q, mode: 'insensitive' } },
                { incidentDescription: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 10,
            select: { id: true, claimNumber: true, status: true, incidentDescription: true },
          })
        : Promise.resolve([]),
      can('policies:read')
        ? this.prisma.policy.findMany({
            where: {
              OR: [
                { policyNumber: { contains: q, mode: 'insensitive' } },
                { vehicleModel: { contains: q, mode: 'insensitive' } },
                { vehicleVin: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 10,
            select: { id: true, policyNumber: true, lifecycleStatus: true, vehicleModel: true },
          })
        : Promise.resolve([]),
      can('rbac:users_assign')
        ? this.prisma.user.findMany({
            where: {
              OR: [
                { username: { contains: q, mode: 'insensitive' } },
                { fullName: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 10,
            select: { id: true, username: true, fullName: true, email: true, isActive: true },
          })
        : Promise.resolve([]),
      can('documents:read')
        ? this.prisma.managedDocument.findMany({
            where: {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { entityId: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 10,
            select: { id: true, title: true, category: true, status: true, entityType: true, entityId: true },
          })
        : Promise.resolve([]),
      can('fraud:investigate')
        ? this.prisma.fraudInvestigation.findMany({
            where: {
              OR: [
                { caseNumber: { contains: q, mode: 'insensitive' } },
                { findings: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 10,
            select: { id: true, caseNumber: true, claimId: true, status: true },
          })
        : Promise.resolve([]),
    ]);

    return { claims, policies, users, documents, investigations };
  }

  listFeatureFlags() {
    return this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
  }

  async upsertFeatureFlag(
    userId: string,
    body: {
      key: string;
      name: string;
      description?: string;
      isEnabled: boolean;
      rolloutPercent?: number;
      allowedRolesJson?: string[];
      environment?: string;
    },
  ) {
    if (!body.key || !body.name) throw new BadRequestException('Feature flag key and name are required.');
    const existing = await this.prisma.featureFlag.findUnique({ where: { key: body.key } });
    const flag = await this.prisma.featureFlag.upsert({
      where: { key: body.key },
      update: {
        name: body.name,
        description: body.description,
        isEnabled: body.isEnabled,
        rolloutPercent: body.rolloutPercent ?? 100,
        allowedRolesJson: body.allowedRolesJson ?? undefined,
        environment: body.environment || 'all',
        updatedById: userId,
      },
      create: {
        key: body.key,
        name: body.name,
        description: body.description,
        isEnabled: body.isEnabled,
        rolloutPercent: body.rolloutPercent ?? 100,
        allowedRolesJson: body.allowedRolesJson ?? [],
        environment: body.environment || 'all',
        updatedById: userId,
      },
    });

    await this.prisma.systemConfigHistory.create({
      data: {
        settingKey: `flag:${body.key}`,
        previousValue: existing ? String(existing.isEnabled) : null,
        newValue: String(body.isEnabled),
        changedById: userId,
        reason: 'Feature flag updated',
      },
    });
    return flag;
  }

  listConfigHistory() {
    return this.prisma.systemConfigHistory.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async rollbackConfig(historyId: string, userId: string) {
    const entry = await this.prisma.systemConfigHistory.findUnique({ where: { id: historyId } });
    if (!entry || entry.previousValue === null) {
      throw new NotFoundException('Rollbackable config history entry not found.');
    }
    if (entry.settingKey.startsWith('flag:')) {
      const key = entry.settingKey.replace(/^flag:/, '');
      const restored = entry.previousValue === 'true';
      return this.upsertFeatureFlag(userId, {
        key,
        name: key,
        isEnabled: restored,
      });
    }
    const setting = await this.prisma.systemSetting.update({
      where: { key: entry.settingKey },
      data: { value: entry.previousValue },
    });
    await this.prisma.systemConfigHistory.create({
      data: {
        settingKey: entry.settingKey,
        previousValue: entry.newValue,
        newValue: entry.previousValue,
        changedById: userId,
        reason: `Rolled back to history ${historyId}`,
      },
    });
    return setting;
  }

  async getRetentionSummary() {
    const [auditCount, securityCount, archivedAuditCount, docCount, claimCount] = await Promise.all([
      this.prisma.systemActivityAuditLog.count(),
      this.prisma.securityAuditLog.count(),
      this.prisma.systemActivityAuditLog.count({ where: { archivedAt: { not: null } } }),
      this.prisma.managedDocument.count(),
      this.prisma.claim.count({ where: { archivedAt: { not: null } } }),
    ]);
    return {
      policies: [
        { domain: 'Financial Ledger & Journals', retentionYears: 7, deletionAllowed: false },
        { domain: 'Activity & Security Audit Hash Chains', retentionYears: 7, deletionAllowed: false },
        { domain: 'Historical & Settled Claims', retentionYears: 7, deletionAllowed: false },
        { domain: 'Managed Policy & Claim Documents', retentionYears: 5, deletionAllowed: false },
      ],
      counts: { auditCount, securityCount, archivedAuditCount, docCount, archivedClaimsCount: claimCount },
    };
  }

  listImports() {
    return this.prisma.importJob.findMany({ orderBy: { createdAt: 'desc' }, take: 50 });
  }

  async validateImport(
    userId: string,
    body: { entityType: 'PARTS' | 'GARAGES'; fileName: string; rows: Array<Record<string, any>> },
  ) {
    if (!['PARTS', 'GARAGES'].includes(body.entityType) || !Array.isArray(body.rows)) {
      throw new BadRequestException('Supported entityType is PARTS or GARAGES with rows array.');
    }
    const errors: Array<{ row: number; message: string }> = [];
    const seen = new Set<string>();

    body.rows.forEach((row, idx) => {
      if (body.entityType === 'PARTS') {
        if (!row.partCode || !row.partName) errors.push({ row: idx + 1, message: 'partCode and partName are required.' });
        else if (seen.has(String(row.partCode))) errors.push({ row: idx + 1, message: `Duplicate partCode ${row.partCode}` });
        else seen.add(String(row.partCode));
      } else {
        if (!row.garageCode || !row.name) errors.push({ row: idx + 1, message: 'garageCode and name are required.' });
        else if (seen.has(String(row.garageCode))) errors.push({ row: idx + 1, message: `Duplicate garageCode ${row.garageCode}` });
        else seen.add(String(row.garageCode));
      }
    });

    const job = await this.prisma.importJob.create({
      data: {
        entityType: body.entityType,
        fileName: body.fileName || `${body.entityType.toLowerCase()}.csv`,
        status: errors.length === 0 ? 'VALIDATED' : 'FAILED',
        totalRows: body.rows.length,
        successRows: body.rows.length - errors.length,
        errorRows: errors.length,
        errorsJson: errors,
        createdById: userId,
      },
    });
    return { job, errors };
  }

  async commitImport(
    jobId: string,
    userId: string,
    rows: Array<Record<string, any>>,
  ) {
    const job = await this.prisma.importJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException('Import job not found.');
    if (job.status !== 'VALIDATED') {
      throw new BadRequestException('Only VALIDATED import jobs can be committed.');
    }

    let successRows = 0;
    await this.prisma.$transaction(async (tx) => {
      for (const row of rows) {
        if (job.entityType === 'PARTS') {
          await tx.vehiclePartCatalog.upsert({
            where: { partCode: String(row.partCode) },
            update: { partName: String(row.partName), oemBasePrice: Number(row.oemBasePrice || 100) },
            create: {
              partCode: String(row.partCode),
              partName: String(row.partName),
              partType: row.partType || 'BUMPER_FRONT',
              materialType: row.materialType || 'PLASTIC',
              oemBasePrice: Number(row.oemBasePrice || 100),
              aftermarketPrice: Number(row.aftermarketPrice || 75),
              defaultLaborHours: Number(row.defaultLaborHours || 1),
              laborRatePerHour: Number(row.laborRatePerHour || 85),
            },
          });
          successRows++;
        } else if (job.entityType === 'GARAGES') {
          const code = String(row.code || row.garageCode || '');
          await tx.repairGarage.upsert({
            where: { code },
            update: { name: String(row.name), city: String(row.city || 'Metro') },
            create: {
              code,
              name: String(row.name),
              city: String(row.city || 'Metro'),
              phone: row.phone ? String(row.phone) : null,
              email: row.email ? String(row.email) : null,
            },
          });
          successRows++;
        }
      }
    });

    const updated = await this.prisma.importJob.update({
      where: { id: jobId },
      data: { status: 'IMPORTED', successRows },
    });

    await this.auditService.recordActivity({
      userId,
      action: 'BULK_IMPORT_COMMITTED',
      entityType: 'ImportJob',
      entityId: jobId,
      metadata: { entityType: job.entityType, successRows },
    });

    return updated;
  }

  async getObservabilityMetrics() {
    const t0 = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - t0;

    const [
      aiQueued,
      aiDeadLetter,
      webhookFailed,
      commFailed,
      activeSessions,
      recentSecurityEvents,
    ] = await Promise.all([
      this.prisma.aiProcessingJob.count({ where: { status: { in: ['QUEUED', 'PROCESSING', 'RETRYING'] } } }),
      this.prisma.aiProcessingJob.count({ where: { status: 'DEAD_LETTER' } }),
      this.prisma.webhookDelivery.count({ where: { status: { in: ['FAILED', 'DEAD_LETTER'] } } }),
      this.prisma.notificationDelivery.count({ where: { status: 'FAILED' } }),
      this.prisma.refreshToken.count({ where: { revokedAt: null, expiresAt: { gt: new Date() } } }),
      this.prisma.securityAuditLog.count({ where: { createdAt: { gt: new Date(Date.now() - 86400000) } } }),
    ]);

    const mem = process.memoryUsage();
    return {
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database: { status: 'UP', latencyMs: dbLatencyMs },
      redis: await this.redis.ping(),
      memoryMb: {
        rss: Math.round(mem.rss / 1048576),
        heapUsed: Math.round(mem.heapUsed / 1048576),
        systemFree: Math.round(os.freemem() / 1048576),
      },
      queues: {
        aiQueuedOrRetrying: aiQueued,
        aiDeadLetter,
        webhookFailedOrDead: webhookFailed,
        notificationFailed: commFailed,
      },
      security: {
        activeSessions,
        securityEventsLast24h: recentSecurityEvents,
      },
    };
  }
}

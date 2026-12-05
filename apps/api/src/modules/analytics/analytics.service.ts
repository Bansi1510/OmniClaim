import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export interface AnalyticsFilterQuery {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  productId?: string;
  userId?: string;
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private parseDateRange(startDate?: string, endDate?: string) {
    const filter: { gte?: Date; lte?: Date } = {};
    if (startDate) {
      const d = new Date(startDate);
      if (!Number.isNaN(d.getTime())) filter.gte = d;
    }
    if (endDate) {
      const d = new Date(endDate);
      if (!Number.isNaN(d.getTime())) filter.lte = d;
    }
    return Object.keys(filter).length > 0 ? filter : undefined;
  }

  async getDashboardAnalytics(query: AnalyticsFilterQuery) {
    const createdAtFilter = this.parseDateRange(query.startDate, query.endDate);
    const now = new Date();

    const policyWhere: any = {};
    if (createdAtFilter) policyWhere.createdAt = createdAtFilter;
    if (query.productId) policyWhere.productId = query.productId;
    if (query.userId) policyWhere.policyHolderId = query.userId;

    const claimWhere: any = { archivedAt: null };
    if (createdAtFilter) claimWhere.createdAt = createdAtFilter;
    if (query.userId) claimWhere.policy = { policyHolderId: query.userId };

    const [
      policies,
      claims,
      payments,
      fraudScorecards,
      aiJobs,
      aiAssessments,
      renewals,
    ] = await Promise.all([
      this.prisma.policy.findMany({
        where: policyWhere,
        select: {
          id: true,
          lifecycleStatus: true,
          isActive: true,
          endDate: true,
          annualPremium: true,
          product: { select: { name: true, category: { select: { name: true } } } },
        },
      }),
      this.prisma.claim.findMany({
        where: claimWhere,
        select: {
          id: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          actuarialAssessment: { select: { netPayout: true } },
        },
      }),
      this.prisma.policyPayment.findMany({
        where: createdAtFilter ? { createdAt: createdAtFilter } : {},
        select: { status: true, amount: true },
      }),
      this.prisma.fraudScorecard.findMany({
        select: { riskTier: true, compositeScore: true },
      }),
      this.prisma.aiProcessingJob.findMany({
        select: { status: true },
      }),
      this.prisma.aIDamageAssessment.findMany({
        select: { assessmentJson: true, manualReviewReq: true },
      }),
      this.prisma.policyRenewal.count({
        where: createdAtFilter ? { createdAt: createdAtFilter } : {},
      }),
    ]);

    const totalPolicies = policies.length;
    const activePolicies = policies.filter((p) => p.isActive && p.endDate >= now).length;
    const expiredPolicies = policies.filter((p) => p.endDate < now || p.lifecycleStatus === 'EXPIRED').length;
    const pendingPolicies = policies.filter((p) => !p.isActive && p.endDate >= now).length;

    const totalClaims = claims.length;
    const approvedClaims = claims.filter((c) => c.status === 'APPROVED').length;
    const rejectedClaims = claims.filter((c) => c.status === 'REJECTED').length;
    const settledClaims = claims.filter((c) => c.status === 'SETTLED').length;
    const pendingClaims = claims.filter((c) => !['APPROVED', 'REJECTED', 'SETTLED'].includes(c.status)).length;

    const totalPremiumsCollected = payments
      .filter((p) => p.status === 'SUCCEEDED')
      .reduce((acc, p) => acc + Number(p.amount || 0), 0);
    const failedPaymentsCount = payments.filter((p) => p.status === 'FAILED').length;

    const totalClaimPayouts = claims
      .filter((c) => ['APPROVED', 'SETTLED'].includes(c.status))
      .reduce((acc, c) => acc + Number(c.actuarialAssessment?.netPayout || 0), 0);

    const settledWithTime = claims.filter((c) => c.status === 'SETTLED' && c.updatedAt && c.createdAt);
    const avgProcessingHours =
      settledWithTime.length > 0
        ? settledWithTime.reduce((acc, c) => acc + (c.updatedAt.getTime() - c.createdAt.getTime()) / 3600000, 0) /
          settledWithTime.length
        : 0;

    const decidedCount = approvedClaims + settledClaims + rejectedClaims;
    const approvalRatio = decidedCount > 0 ? Number((((approvedClaims + settledClaims) / decidedCount) * 100).toFixed(2)) : 0;
    const rejectionRatio = decidedCount > 0 ? Number(((rejectedClaims / decidedCount) * 100).toFixed(2)) : 0;

    const highOrCriticalFraud = fraudScorecards.filter((f) => ['HIGH', 'CRITICAL'].includes(f.riskTier)).length;
    const avgFraudScore =
      fraudScorecards.length > 0
        ? Number((fraudScorecards.reduce((a, b) => a + b.compositeScore, 0) / fraudScorecards.length).toFixed(2))
        : 0;

    const confidences = aiAssessments
      .map((a) => Number((a.assessmentJson as any)?.confidence ?? (a.assessmentJson as any)?.avgConfidence ?? 0.85))
      .filter((n) => !Number.isNaN(n));
    const avgAiConfidence =
      confidences.length > 0
        ? Number(((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 100).toFixed(2))
        : 0;
    const manualOverrideCount = aiAssessments.filter((a) => a.manualReviewReq).length;

    const categoryMap = new Map<string, { category: string; policies: number; premiums: number }>();
    const productMap = new Map<string, { product: string; policies: number; premiums: number }>();
    for (const p of policies) {
      const cat = p.product?.category?.name || 'Uncategorized';
      const prod = p.product?.name || 'Standard';
      const cEntry = categoryMap.get(cat) || { category: cat, policies: 0, premiums: 0 };
      cEntry.policies += 1;
      cEntry.premiums += Number(p.annualPremium || 0);
      categoryMap.set(cat, cEntry);

      const pEntry = productMap.get(prod) || { product: prod, policies: 0, premiums: 0 };
      pEntry.policies += 1;
      pEntry.premiums += Number(p.annualPremium || 0);
      productMap.set(prod, pEntry);
    }

    return {
      kpis: {
        totalPolicies,
        activePolicies,
        expiredPolicies,
        pendingPolicies,
        totalClaims,
        approvedClaims,
        rejectedClaims,
        settledClaims,
        pendingClaims,
        totalPremiumsCollected: Number(totalPremiumsCollected.toFixed(2)),
        totalClaimPayouts: Number(totalClaimPayouts.toFixed(2)),
        avgProcessingHours: Number(avgProcessingHours.toFixed(2)),
        approvalRatio,
        rejectionRatio,
        policyRenewalsCount: renewals,
        failedPaymentsCount,
        highOrCriticalFraudCount: highOrCriticalFraud,
        avgFraudScore,
        aiTotalJobs: aiJobs.length,
        aiCompletedJobs: aiJobs.filter((j) => j.status === 'COMPLETED').length,
        aiFailedOrDeadJobs: aiJobs.filter((j) => ['FAILED', 'DEAD_LETTER'].includes(j.status)).length,
        avgAiConfidencePercent: avgAiConfidence,
        manualOverrideCount,
      },
      byCategory: Array.from(categoryMap.values()),
      byProduct: Array.from(productMap.values()),
    };
  }

  async createExportJob(
    userId: string,
    dto: { reportType: string; format: 'CSV' | 'XLSX' | 'PDF'; filters?: AnalyticsFilterQuery },
  ) {
    const allowedTypes = ['CLAIMS', 'POLICIES', 'FINANCIAL', 'AI_PERFORMANCE', 'FRAUD'];
    const allowedFormats = ['CSV', 'XLSX', 'PDF'];
    if (!allowedTypes.includes(dto.reportType)) {
      throw new BadRequestException(`Unsupported reportType: ${dto.reportType}`);
    }
    if (!allowedFormats.includes(dto.format)) {
      throw new BadRequestException(`Unsupported export format: ${dto.format}`);
    }

    const dashboard = await this.getDashboardAnalytics(dto.filters || {});
    let rows: Record<string, unknown>[] = [];
    if (dto.reportType === 'CLAIMS') {
      const claims = await this.prisma.claim.findMany({
        take: 1000,
        orderBy: { createdAt: 'desc' },
        select: {
          claimNumber: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          actuarialAssessment: { select: { netPayout: true } },
        },
      });
      rows = claims.map((c) => ({
        claimNumber: c.claimNumber,
        status: c.status,
        netPayout: Number(c.actuarialAssessment?.netPayout || 0),
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      }));
    } else if (dto.reportType === 'POLICIES') {
      rows = await this.prisma.policy.findMany({
        take: 1000,
        orderBy: { createdAt: 'desc' },
        select: {
          policyNumber: true,
          lifecycleStatus: true,
          annualPremium: true,
          coverageLimit: true,
          startDate: true,
          endDate: true,
        },
      });
    } else if (dto.reportType === 'FINANCIAL') {
      rows = await this.prisma.ledgerJournalEntry.findMany({
        take: 1000,
        orderBy: { createdAt: 'desc' },
        select: {
          entryNumber: true,
          description: true,
          status: true,
          postedAt: true,
          createdAt: true,
        },
      });
    } else if (dto.reportType === 'FRAUD') {
      rows = await this.prisma.fraudScorecard.findMany({
        take: 1000,
        orderBy: { createdAt: 'desc' },
        select: { claimId: true, compositeScore: true, riskTier: true, createdAt: true },
      });
    } else {
      rows = [dashboard.kpis];
    }

    const job = await this.prisma.exportJob.create({
      data: {
        userId,
        reportType: dto.reportType,
        format: dto.format,
        filtersJson: (dto.filters || {}) as any,
        status: 'COMPLETED',
        rowCount: rows.length,
        fileKey: `exports/${dto.reportType.toLowerCase()}-${Date.now()}.${dto.format.toLowerCase()}`,
        completedAt: new Date(),
      },
    });

    await this.auditService.recordActivity({
      userId,
      action: 'ANALYTICS_REPORT_EXPORTED',
      entityType: 'ExportJob',
      entityId: job.id,
      metadata: { reportType: dto.reportType, format: dto.format, rowCount: rows.length },
    });

    return { job, previewRows: rows.slice(0, 100), rows };
  }

  async listExportJobs() {
    return this.prisma.exportJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}

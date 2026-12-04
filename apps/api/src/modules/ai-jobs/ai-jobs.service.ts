import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ClaimFsmService } from '../fsm/claim-fsm.service';
import { AiJobStatus, ClaimStatus } from '@omniclaim/database';
import * as crypto from 'crypto';

@Injectable()
export class AiJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AiJobsService.name);
  private reaperInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly fsmService?: ClaimFsmService,
  ) {}

  onModuleInit() {
    // Periodic timeout & retry reaper (prevents claims from staying stuck in AI_PROCESSING forever)
    if (process.env.NODE_ENV !== 'test') {
      this.reaperInterval = setInterval(() => {
        this.reapTimedOutJobs().catch((err) =>
          this.logger.warn(`AI job reaper sweep error: ${(err as Error).message}`),
        );
      }, 60 * 1000);
      this.reaperInterval.unref?.();
    }
  }

  onModuleDestroy() {
    if (this.reaperInterval) {
      clearInterval(this.reaperInterval);
      this.reaperInterval = null;
    }
  }

  /**
   * Enqueues a durable AI processing job with an idempotencyKey and dispatches to FastAPI if configured.
   */
  async enqueueClaimAnalysis(params: {
    claimId: string;
    evidenceIds?: string[];
    idempotencyKey?: string;
    modelVersion?: string;
    userId: string;
  }) {
    const claim = await this.prisma.claim.findUnique({
      where: { id: params.claimId },
      include: { evidences: true, billDocuments: true },
    });
    if (!claim) {
      throw new NotFoundException(`Claim ${params.claimId} not found.`);
    }

    const evidenceIds =
      params.evidenceIds && params.evidenceIds.length > 0
        ? params.evidenceIds
        : claim.evidences.map((e) => e.id);

    const effectiveKey =
      params.idempotencyKey ||
      `AIJOB-${claim.id}-${crypto
        .createHash('sha256')
        .update(evidenceIds.slice().sort().join(','))
        .digest('hex')
        .slice(0, 12)}`;

    const existing = await this.prisma.aiProcessingJob.findUnique({
      where: { idempotencyKey: effectiveKey },
    });
    if (
      existing &&
      (existing.status === AiJobStatus.QUEUED ||
        existing.status === AiJobStatus.PROCESSING ||
        existing.status === AiJobStatus.COMPLETED)
    ) {
      return { job: existing, idempotentReplay: true };
    }

    const job = await this.prisma.aiProcessingJob.upsert({
      where: { idempotencyKey: effectiveKey },
      create: {
        idempotencyKey: effectiveKey,
        claimId: claim.id,
        evidenceIdsJson: evidenceIds,
        status: AiJobStatus.QUEUED,
        attemptCount: 1,
        maxAttempts: 3,
        modelVersion: params.modelVersion || process.env.AI_MODEL_VERSION || 'yolov8n-paddleocr-v1',
        ruleVersion: 'v1-db-rules',
        queuedAt: new Date(),
      },
      update: {
        status: AiJobStatus.QUEUED,
        attemptCount: { increment: 1 },
        lastError: null,
        failedAt: null,
        nextRetryAt: null,
      },
    });

    if (
      this.fsmService &&
      this.fsmService.isTransitionAllowed(claim.status, ClaimStatus.AI_PROCESSING)
    ) {
      await this.fsmService.executeTransition({
        claimId: claim.id,
        targetStatus: ClaimStatus.AI_PROCESSING,
        expectedVersion: claim.version,
        userId: params.userId,
        reason: `Queued persistent AI job ${job.id}`,
      });
    }

    // Attempt non-blocking dispatch to FastAPI AI microservice
    const aiUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    try {
      const apiBase = process.env.PUBLIC_API_URL || 'http://localhost:4000';
      const res = await fetch(`${aiUrl.replace(/\/$/, '')}/api/v1/analyze/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          claimId: claim.id,
          jobId: job.id,
          idempotencyKey: job.idempotencyKey,
          callbackUrl: `${apiBase}/api/v1/webhooks/ai-completion`,
          evidenceImages: claim.evidences.map((e) => ({
            id: e.id,
            url: e.fileUrl,
            latitude: e.deviceLatitude,
            longitude: e.deviceLongitude,
          })),
          billDocuments: claim.billDocuments.map((b) => ({
            id: b.id,
            url: b.fileUrl,
          })),
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (res.ok) {
        const updated = await this.prisma.aiProcessingJob.update({
          where: { id: job.id },
          data: { status: AiJobStatus.PROCESSING, startedAt: new Date() },
        });
        return { job: updated, idempotentReplay: false };
      }

      await this.recordJobFailure(job.id, `AI service returned HTTP ${res.status}`);
    } catch (err) {
      await this.recordJobFailure(job.id, `AI service unreachable: ${(err as Error).message}`);
    }

    const latest = await this.prisma.aiProcessingJob.findUnique({ where: { id: job.id } });
    return { job: latest, idempotentReplay: false };
  }

  /**
   * Records failure with exponential backoff; moves to DEAD_LETTER + AI_ANALYSIS_FAILED once exhausted.
   */
  async recordJobFailure(jobId: string, errorMessage: string) {
    const job = await this.prisma.aiProcessingJob.findUnique({ where: { id: jobId } });
    if (!job) return null;

    const exhausted = job.attemptCount >= job.maxAttempts;
    const backoffSeconds = Math.min(300, Math.pow(2, job.attemptCount) * 15);
    const nextRetryAt = exhausted ? null : new Date(Date.now() + backoffSeconds * 1000);

    const updated = await this.prisma.aiProcessingJob.update({
      where: { id: jobId },
      data: {
        status: exhausted ? AiJobStatus.DEAD_LETTER : AiJobStatus.RETRYING,
        lastError: errorMessage.slice(0, 500),
        failedAt: new Date(),
        nextRetryAt,
      },
    });

    if (exhausted && this.fsmService) {
      const claim = await this.prisma.claim.findUnique({ where: { id: job.claimId } });
      const sysUser = await this.prisma.user.findFirst({ where: { isSuperAdmin: true } });
      if (
        claim &&
        sysUser &&
        claim.status === ClaimStatus.AI_PROCESSING &&
        this.fsmService.isTransitionAllowed(claim.status, ClaimStatus.AI_ANALYSIS_FAILED)
      ) {
        await this.fsmService.executeTransition({
          claimId: claim.id,
          targetStatus: ClaimStatus.AI_ANALYSIS_FAILED,
          expectedVersion: claim.version,
          userId: sysUser.id,
          reason: `AI job ${jobId} exhausted ${job.maxAttempts} attempts; routed to manual fallback.`,
        });
      }
    }

    return updated;
  }

  /**
   * Marks stale QUEUED/PROCESSING jobs (> 5m) as failed/retrying so claims never remain stuck in AI_PROCESSING.
   */
  async reapTimedOutJobs(timeoutMs = 5 * 60 * 1000) {
    const cutoff = new Date(Date.now() - timeoutMs);
    const staleJobs = await this.prisma.aiProcessingJob.findMany({
      where: {
        status: { in: [AiJobStatus.QUEUED, AiJobStatus.PROCESSING] },
        updatedAt: { lt: cutoff },
      },
      take: 25,
    });

    for (const job of staleJobs) {
      await this.recordJobFailure(job.id, 'AI processing job timed out waiting for completion callback.');
    }

    return { reapedCount: staleJobs.length };
  }

  async manualRetryJob(jobId: string, userId: string) {
    const job = await this.prisma.aiProcessingJob.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException(`AI job ${jobId} not found.`);
    if (job.status === AiJobStatus.COMPLETED) {
      throw new BadRequestException(`AI job ${jobId} is already COMPLETED.`);
    }

    await this.prisma.aiProcessingJob.update({
      where: { id: jobId },
      data: {
        status: AiJobStatus.QUEUED,
        attemptCount: 0,
        nextRetryAt: null,
        lastError: null,
      },
    });

    return this.enqueueClaimAnalysis({
      claimId: job.claimId,
      idempotencyKey: job.idempotencyKey,
      modelVersion: job.modelVersion || undefined,
      userId,
    });
  }

  async listJobs(claimId?: string) {
    return this.prisma.aiProcessingJob.findMany({
      where: claimId ? { claimId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}

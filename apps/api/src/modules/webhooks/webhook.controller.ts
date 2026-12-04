import {
  Controller,
  Post,
  Body,
  Headers,
  UnauthorizedException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { ClaimFsmService } from '../fsm/claim-fsm.service';
import { ReconciliationService } from '../reconciliation/reconciliation.service';
import { ActuarialService } from '../actuarial/actuarial.service';
import { FraudEngineService } from '../fraud/fraud.service';
import { StpRuleEngineService } from '../stp/stp.service';
import { ClaimStatus, VehiclePartType, MaterialType, DamageSeverity, Prisma, AiJobStatus } from '@omniclaim/database';
import { ErrorMessage } from '@omniclaim/shared-types';
import * as crypto from 'crypto';

@ApiTags('AI Webhooks')
@Controller('api/v1/webhooks')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);
  private readonly hmacSecret =
    process.env.AI_WEBHOOK_SECRET ||
    process.env.HMAC_SECRET ||
    'omniclaim_production_hmac_secret_key_2026';

  private canonicalJsonStringify(value: unknown): string {
    if (value === null || typeof value !== 'object') {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.canonicalJsonStringify(item)).join(',')}]`;
    }
    const obj = value as Record<string, unknown>;
    const sortedKeys = Object.keys(obj).sort();
    const entries = sortedKeys
      .filter((k) => obj[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${this.canonicalJsonStringify(obj[k])}`);
    return `{${entries.join(',')}}`;
  }

  private matchesSignature(raw: string, signature: string): boolean {
    if (typeof signature !== 'string' || !signature.trim()) return false;
    const normalized = signature.trim().replace(/^sha256=/i, '');
    const expected = crypto
      .createHmac('sha256', this.hmacSecret)
      .update(raw)
      .digest('hex');
    return (
      normalized.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(normalized, 'utf8'), Buffer.from(expected, 'utf8'))
    );
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly fsmService: ClaimFsmService,
    private readonly reconciliationService: ReconciliationService,
    private readonly actuarialService: ActuarialService,
    private readonly fraudService: FraudEngineService,
    private readonly stpService: StpRuleEngineService,
  ) {}

  @Post('ai-completion')
  @ApiOperation({ summary: 'HMAC-Signed Webhook dispatched by FastAPI upon inference completion' })
  async handleAiCompletion(
    @Body() payload: any,
    @Headers('x-omniclaim-signature') signature: string,
  ) {
    // 1. Enforce strict timing-safe HMAC-SHA256 verification matching Python sort_keys canonical JSON (and raw JSON fallback)
    const canonicalSorted = this.canonicalJsonStringify(payload);
    const rawJson = JSON.stringify(payload);
    const isValid =
      this.matchesSignature(canonicalSorted, signature) ||
      this.matchesSignature(rawJson, signature);

    if (!isValid) {
      this.logger.warn(`Rejected AI webhook for claim ${payload?.claimId}: invalid HMAC signature`);
      throw new UnauthorizedException(ErrorMessage.INVALID_HMAC_SIGNATURE);
    }

    const { claimId, jobId, idempotencyKey, modelVersion, damages, billItems, imageFeatures } = payload;
    if (!claimId) {
      throw new NotFoundException('Webhook payload missing claimId.');
    }
    const existingClaim = await this.prisma.claim.findUnique({
      where: { id: claimId },
      select: { id: true },
    });
    if (!existingClaim) {
      throw new NotFoundException(`Claim ${claimId} not found.`);
    }

    // Idempotent AI job callback check (prevents duplicate damage/bill rows on webhook replay)
    const effectiveJob = jobId
      ? await this.prisma.aiProcessingJob.findUnique({ where: { id: jobId } })
      : idempotencyKey
        ? await this.prisma.aiProcessingJob.findUnique({ where: { idempotencyKey } })
        : null;

    if (effectiveJob && effectiveJob.status === AiJobStatus.COMPLETED) {
      this.logger.warn(`Idempotent AI webhook replay ignored for job ${effectiveJob.id} (claim ${claimId}).`);
      return {
        success: true,
        idempotentReplay: true,
        claimId,
        jobId: effectiveJob.id,
      };
    }

    const damageList = Array.isArray(damages) ? damages : [];
    const avgConfidence =
      damageList.length > 0
        ? damageList.reduce((sum: number, d: any) => sum + Number(d.confidence || 0), 0) / damageList.length
        : 1;
    const requiresHumanReview = avgConfidence < 0.75 || payload.status === 'FAILED';
    const resolvedModelVersion = modelVersion || effectiveJob?.modelVersion || 'yolov8n-paddleocr-v1';

    this.logger.log(`Processing AI inference results for claim ${claimId} (model=${resolvedModelVersion}, avgConf=${avgConfidence.toFixed(2)})...`);

    // 2. Persist AI evidence/damage/OCR records atomically while preserving original AI findings
    await this.prisma.$transaction(async (tx) => {
      for (const d of damageList) {
        await tx.detectedDamage.create({
          data: {
            claimId,
            evidenceId: d.evidenceId,
            partType: d.partType as VehiclePartType,
            materialType: d.materialType as MaterialType,
            severity: d.severity as DamageSeverity,
            confidence: d.confidence,
            boundingBoxJson: d.boundingBox,
            repairAction: d.recommendedAction,
            modelVersion: resolvedModelVersion,
            aiJobId: effectiveJob?.id || jobId || null,
          },
        });
      }

      for (const item of billItems || []) {
        await tx.billLineItem.create({
          data: {
            billDocumentId: item.billDocumentId,
            rawDescription: item.rawDescription,
            partType: item.inferredPartType as VehiclePartType | null,
            materialType: item.inferredMaterialType as MaterialType | null,
            isLabor: item.isLabor,
            claimedCost: new Prisma.Decimal(item.claimedCost),
            ocrConfidence: item.ocrConfidence,
          },
        });
      }

      for (const feat of imageFeatures || []) {
        await tx.claimEvidence.update({
          where: { id: feat.evidenceId },
          data: {
            pHash: feat.pHash,
          },
        });
      }

      await tx.aIDamageAssessment.upsert({
        where: { claimId },
        create: {
          claimId,
          assessmentJson: payload,
          originalAssessmentJson: payload,
          modelVersion: resolvedModelVersion,
          aiJobId: effectiveJob?.id || jobId || null,
          manualReviewReq: requiresHumanReview,
        },
        update: {
          assessmentJson: payload,
          modelVersion: resolvedModelVersion,
          aiJobId: effectiveJob?.id || jobId || null,
          manualReviewReq: requiresHumanReview,
        },
      });

      if (effectiveJob) {
        await tx.aiProcessingJob.update({
          where: { id: effectiveJob.id },
          data: {
            status: AiJobStatus.COMPLETED,
            modelVersion: resolvedModelVersion,
            avgConfidence,
            requiresHumanReview,
            rawResultJson: payload,
            completedAt: new Date(),
          },
        });
      }
    });

    // 3. Run downstream verification engines
    await this.reconciliationService.reconcileClaimBills(claimId);
    await this.actuarialService.computeNetPayout(claimId);
    await this.fraudService.evaluateClaimFraud(claimId);

    const systemUser = await this.prisma.user.findFirst({
      where: { isSuperAdmin: true },
      select: { id: true },
    });
    const actorUserId = systemUser?.id || 'ai-orchestrator-system';

    // 4. Evaluate STP eligibility (advisory recommendation only; never directly settles payout)
    const stpResult = await this.stpService.evaluateAndExecuteStp(claimId, actorUserId);

    // 5. Route AI_PROCESSING -> MANUAL_REVIEW (if low confidence) or TRIAGE_PENDING via FSM
    const claim = await this.prisma.claim.findUniqueOrThrow({ where: { id: claimId } });
    if (claim.status === ClaimStatus.AI_PROCESSING && systemUser) {
      const targetStatus = requiresHumanReview ? ClaimStatus.MANUAL_REVIEW : ClaimStatus.TRIAGE_PENDING;
      await this.fsmService.executeTransition({
        claimId,
        targetStatus,
        expectedVersion: claim.version,
        userId: systemUser.id,
        reason: requiresHumanReview
          ? `Low AI confidence (${avgConfidence.toFixed(2)} < 0.75); routed to Manual Adjuster Review`
          : `AI Analysis complete (${stpResult.recommendation}); routed to Adjuster Triage queue`,
      });
    }

    this.logger.log(`AI completion pipeline successfully finished for claim ${claimId}`);
    return { success: true, claimId, stpResult };
  }
}

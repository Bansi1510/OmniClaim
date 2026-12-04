import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  Delete,
  Res,
  UseGuards,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiOperation, ApiQuery, ApiProperty } from '@nestjs/swagger';
import { ClaimsService } from './claims.service';
import {
  CreateClaimDto,
  UpdateClaimDto,
  TransitionClaimDto,
  AssignAdjusterDto,
  CreateClaimSupplementDto,
  ReopenClaimDto,
  CaptureEvidenceDto,
  StaffExceptionEvidenceDto,
  ArchiveClaimDto,
} from './dto/claims.dto';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { ReconciliationService } from '../reconciliation/reconciliation.service';
import { ActuarialService } from '../actuarial/actuarial.service';
import { FraudEngineService } from '../fraud/fraud.service';
import { LedgerService } from '../ledger/ledger.service';
import { StpRuleEngineService } from '../stp/stp.service';
import { ClaimStatus } from '@omniclaim/database';
import { IsString, IsNotEmpty, IsBoolean, IsNumber } from 'class-validator';

class SettleClaimDto {
  @ApiProperty({ example: 'ACH', enum: ['ACH', 'UPI', 'STRIPE', 'DIRECT_GARAGE'] })
  @IsString()
  @IsNotEmpty()
  payoutMethod: 'ACH' | 'UPI' | 'STRIPE' | 'DIRECT_GARAGE';
}

class OverrideReconciliationDto {
  @ApiProperty({ example: 'item-uuid' })
  @IsString()
  @IsNotEmpty()
  reconciledItemId: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  isApproved: boolean;

  @ApiProperty({ example: 450.00 })
  @IsNumber()
  approvedCost: number;

  @ApiProperty({ example: 'Mechanic provided supplementary physical evidence photo' })
  @IsString()
  @IsNotEmpty()
  reason: string;
}

class OverrideFraudDto {
  @ApiProperty({ example: 'indicator-uuid' })
  @IsString()
  @IsNotEmpty()
  indicatorId: string;

  @ApiProperty({ example: 'Policyholder proved they moved vehicle 2km to gas station for safety' })
  @IsString()
  @IsNotEmpty()
  overrideReason: string;
}

@ApiTags('Claims Management')
@Controller('api/v1/claims')
@UseGuards(DynamicPermissionsGuard)
export class ClaimsController {
  constructor(
    private readonly claimsService: ClaimsService,
    private readonly reconciliationService: ReconciliationService,
    private readonly actuarialService: ActuarialService,
    private readonly fraudService: FraudEngineService,
    private readonly ledgerService: LedgerService,
    private readonly stpService: StpRuleEngineService,
  ) {}

  @Post()
  @RequirePermissions('claims:create')
  @ApiOperation({ summary: 'Initiate a new auto insurance claim' })
  async createClaim(
    @Body() dto: CreateClaimDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.createClaim(dto, user.id);
  }

  private isRestrictedToOwnClaims(user?: AuthenticatedUser): boolean {
    if (!user) return false;
    if (
      user.isSuperAdmin ||
      user.bypassAllPermissions ||
      user.isMasterLogin ||
      user.roles?.includes('SUPER_ADMIN') ||
      user.permissions?.includes('*')
    ) {
      return false;
    }
    const operationalPerms = [
      'claims:update',
      'claims:approve',
      'claims:settle',
      'fraud:read',
      'ledger:read',
      'audit:read',
    ];
    return !operationalPerms.some((perm) => user.permissions?.includes(perm));
  }

  @Get()
  @RequirePermissions('claims:read')
  @ApiOperation({ summary: 'List and filter claims queue' })
  @ApiQuery({ name: 'status', enum: ClaimStatus, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  @ApiQuery({ name: 'includeArchived', type: Boolean, required: false })
  @ApiQuery({ name: 'skip', type: Number, required: false })
  @ApiQuery({ name: 'take', type: Number, required: false })
  async listClaims(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: ClaimStatus,
    @Query('search') search?: string,
    @Query('includeArchived') includeArchived?: string,
    @Query('skip') skip?: string,
    @Query('take') take?: string,
  ) {
    const parsedSkip = skip !== undefined && skip !== '' ? Number(skip) : undefined;
    const parsedTake = take !== undefined && take !== '' ? Number(take) : undefined;
    const policyHolderId = this.isRestrictedToOwnClaims(user) ? user.id : undefined;
    return this.claimsService.listClaims({
      status,
      search,
      policyHolderId,
      includeArchived: includeArchived === 'true' || includeArchived === '1',
      skip: Number.isFinite(parsedSkip) ? parsedSkip : undefined,
      take: Number.isFinite(parsedTake) ? parsedTake : undefined,
    });
  }

  @Get(':id')
  @RequirePermissions('claims:read')
  @ApiOperation({ summary: 'Fetch complete multi-modal claim detail dossier' })
  async getClaim(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const claim = await this.claimsService.getClaimById(id);
    if (this.isRestrictedToOwnClaims(user) && claim.policy?.policyHolderId !== user.id) {
      throw new ForbiddenException('You can only access claims belonging to your own policies.');
    }
    return claim;
  }

  @Patch(':id')
  @RequirePermissions('claims:update')
  @ApiOperation({ summary: 'Dynamically edit claim details, GPS coordinates, or description' })
  async updateClaim(
    @Param('id') id: string,
    @Body() dto: UpdateClaimDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.updateClaim(id, dto, user.id);
  }

  @Delete(':id')
  @RequirePermissions('claims:delete')
  @ApiOperation({ summary: 'Delete an empty DRAFT claim dossier (historical/active claims must be archived)' })
  async deleteClaim(@Param('id') id: string) {
    return this.claimsService.deleteClaim(id);
  }

  @Post(':id/archive')
  @RequirePermissions('claims:delete')
  @ApiOperation({ summary: 'Non-destructively archive a claim while preserving all evidence, financial, and audit history' })
  async archiveClaim(
    @Param('id') id: string,
    @Body() dto: ArchiveClaimDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.archiveClaim(id, dto?.reason, user.id);
  }

  @Post(':id/transition')
  @RequirePermissions('claims:approve')
  @ApiOperation({ summary: 'Atomically transition claim status using FSM & OCC' })
  async transitionClaim(
    @Param('id') id: string,
    @Body() dto: TransitionClaimDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.transitionClaim(id, dto, user.id);
  }

  @Post(':id/reconcile')
  @RequirePermissions('claims:update')
  @ApiOperation({ summary: 'Run Bill Reconciliation Engine (OCR vs YOLO damage diff)' })
  async runReconciliation(@Param('id') id: string) {
    return this.reconciliationService.reconcileClaimBills(id);
  }

  @Post(':id/reconcile/override')
  @RequirePermissions('claims:override_reconciliation')
  @ApiOperation({ summary: 'Manually override a phantom line item' })
  async overrideReconciliationItem(
    @Param('id') id: string,
    @Body() dto: OverrideReconciliationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reconciliationService.overrideLineItem({
      claimId: id,
      reconciledItemId: dto.reconciledItemId,
      isApproved: dto.isApproved,
      approvedCost: dto.approvedCost,
      reason: dto.reason,
      userId: user.id,
    });
  }

  @Post(':id/actuarial')
  @RequirePermissions('claims:update')
  @ApiOperation({ summary: 'Compute Actuarial Depreciation & Net Settlement Math' })
  async runActuarial(@Param('id') id: string) {
    return this.actuarialService.computeNetPayout(id);
  }

  @Post(':id/fraud-evaluate')
  @RequirePermissions('fraud:read')
  @ApiOperation({ summary: 'Compute Multi-Factor Fraud Scorecard & pgvector similarity' })
  async runFraudEvaluation(@Param('id') id: string) {
    return this.fraudService.evaluateClaimFraud(id);
  }

  @Post(':id/fraud/override')
  @RequirePermissions('fraud:override')
  @ApiOperation({ summary: 'Override a triggered fraud flag with justification' })
  async overrideFraudFlag(
    @Param('id') id: string,
    @Body() dto: OverrideFraudDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.fraudService.overrideFraudFlag({
      indicatorId: dto.indicatorId,
      overrideReason: dto.overrideReason,
      userId: user.id,
    });
  }

  @Post(':id/settle')
  @RequirePermissions('claims:settle', 'ledger:post')
  @ApiOperation({ summary: 'Execute final double-entry balanced ledger settlement (requires finance ledger:post separation of duties)' })
  async settleClaim(
    @Param('id') id: string,
    @Body() dto: SettleClaimDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const claim = await this.claimsService.getClaimById(id);
    const payout = claim.actuarialAssessment?.netPayout;
    if (!payout) {
      throw new BadRequestException('Claim requires actuarial assessment before settlement.');
    }

    return this.ledgerService.recordClaimSettlementVouchers({
      claimId: id,
      settlementAmount: payout,
      payoutMethod: dto.payoutMethod,
      userId: user.id,
      idempotencyKey: `SETTLE-${id}`,
    });
  }

  @Post(':id/stp')
  @RequirePermissions('claims:approve')
  @ApiOperation({ summary: 'Execute autonomous Straight-Through Processing (STP) fast-track' })
  async runStp(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.stpService.evaluateAndExecuteStp(id, user.id);
  }

  @Post(':id/assign')
  @RequirePermissions('claims:update')
  @ApiOperation({ summary: 'Assign an adjuster to a claim' })
  async assignAdjuster(
    @Param('id') id: string,
    @Body() dto: AssignAdjusterDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.assignAdjuster(id, dto, user.id);
  }

  @Post(':id/lock')
  @RequirePermissions('claims:read')
  @ApiOperation({ summary: 'Acquire or refresh an adjuster presence lock' })
  async acquireLock(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.acquireLock(id, user.id);
  }

  @Post(':id/supplements')
  @RequirePermissions('claims:create')
  @ApiOperation({ summary: 'Submit a supplemental claim, dispute, or appeal on an existing claim' })
  async createSupplement(
    @Param('id') id: string,
    @Body() dto: CreateClaimSupplementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const claim = await this.claimsService.getClaimById(id);
    if (this.isRestrictedToOwnClaims(user) && claim.policy?.policyHolderId !== user.id) {
      throw new ForbiddenException('You can only submit supplements for your own policies.');
    }
    return this.claimsService.createSupplement(id, dto, user.id);
  }

  @Patch(':id/supplements/:supplementId/review')
  @RequirePermissions('claims:approve')
  @ApiOperation({ summary: 'Review, approve, or reject a claim supplement or dispute' })
  async reviewSupplement(
    @Param('id') id: string,
    @Param('supplementId') supplementId: string,
    @Body()
    body: {
      status: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
      approvedAmount?: number;
      resolutionNotes?: string;
      internalComments?: string;
      reviewDeadline?: string;
    },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.reviewSupplement(id, supplementId, body, user.id);
  }

  @Post(':id/reopen')
  @RequirePermissions('claims:approve')
  @ApiOperation({ summary: 'Reopen a SETTLED or REJECTED claim via FSM with OCC lock check' })
  async reopenClaim(
    @Param('id') id: string,
    @Body() dto: ReopenClaimDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.reopenClaim(id, dto, user.id);
  }

  @Post(':id/evidence/capture')
  @RequirePermissions('claims:create')
  @ApiOperation({ summary: 'Upload guided live-camera claim evidence with server magic-byte validation and SHA-256 checksum' })
  async uploadLiveCameraEvidence(
    @Param('id') id: string,
    @Body() dto: CaptureEvidenceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const claim = await this.claimsService.getClaimById(id);
    if (this.isRestrictedToOwnClaims(user) && claim.policy?.policyHolderId !== user.id) {
      throw new ForbiddenException('You can only capture evidence for claims belonging to your own policies.');
    }
    return this.claimsService.uploadLiveCameraEvidence(id, dto, user.id);
  }

  @Post(':id/evidence/staff-upload')
  @RequirePermissions('claims:update')
  @ApiOperation({ summary: 'Permission-controlled staff exception evidence upload with mandatory reason and audit trail' })
  async uploadStaffExceptionEvidence(
    @Param('id') id: string,
    @Body() dto: StaffExceptionEvidenceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.uploadStaffExceptionEvidence(id, dto, user.id);
  }

  @Get(':id/evidence/:evidenceId/file')
  @RequirePermissions('claims:read')
  @ApiOperation({ summary: 'Access-controlled retrieval of stored claim evidence image' })
  async getEvidenceFile(
    @Param('id') id: string,
    @Param('evidenceId') evidenceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const claim = await this.claimsService.getClaimById(id);
    if (this.isRestrictedToOwnClaims(user) && claim.policy?.policyHolderId !== user.id) {
      throw new ForbiddenException('Access denied to claim evidence belonging to another policyholder.');
    }
    const file = await this.claimsService.getEvidenceFile(id, evidenceId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${file.fileName}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(file.buffer);
  }

  @Delete(':id/lock')
  @RequirePermissions('claims:read')
  @ApiOperation({ summary: 'Release active claim presence lock' })
  async releaseLock(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.claimsService.releaseLock(id, user.id);
  }
}

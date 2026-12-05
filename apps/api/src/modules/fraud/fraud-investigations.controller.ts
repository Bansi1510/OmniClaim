import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Fraud Investigation Cases')
@ApiBearerAuth()
@Controller('api/v1/fraud/investigations')
@UseGuards(DynamicPermissionsGuard)
export class FraudInvestigationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @RequirePermissions('fraud:investigate')
  listCases() {
    return this.prisma.fraudInvestigation.findMany({
      include: { notes: { orderBy: { createdAt: 'desc' } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  @Post()
  @RequirePermissions('fraud:investigate')
  async createCase(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { claimId: string; scorecardId?: string; findings?: string; assignedToId?: string },
  ) {
    if (!body.claimId) throw new BadRequestException('claimId is required.');
    const caseNumber = `SIU-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const created = await this.prisma.fraudInvestigation.create({
      data: {
        caseNumber,
        claimId: body.claimId,
        scorecardId: body.scorecardId || null,
        findings: body.findings || 'Manual SIU investigation opened.',
        assignedToId: body.assignedToId || user.id,
        status: 'OPEN',
      },
    });
    await this.auditService.recordActivity({
      userId: user.id,
      action: 'FRAUD_CASE_OPENED',
      entityType: 'FraudInvestigation',
      entityId: created.id,
      metadata: { caseNumber, claimId: body.claimId },
    });
    return created;
  }

  @Post(':id/notes')
  @RequirePermissions('fraud:investigate')
  async addNote(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { note: string; evidenceIds?: string[] },
  ) {
    const existing = await this.prisma.fraudInvestigation.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Fraud investigation case not found.');
    if (!body.note) throw new BadRequestException('note is required.');

    return this.prisma.fraudInvestigationNote.create({
      data: {
        investigationId: id,
        authorId: user.id,
        note: body.note,
        evidenceIdsJson: body.evidenceIds || [],
      },
    });
  }

  @Post(':id/decide')
  @RequirePermissions('fraud:investigate')
  async decideCase(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      humanDecision: 'CONFIRMED_FRAUD' | 'FALSE_POSITIVE' | 'CLEARED';
      overrideReason: string;
    },
  ) {
    const existing = await this.prisma.fraudInvestigation.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Fraud investigation case not found.');
    if (!body.overrideReason) {
      throw new BadRequestException('Human decision overrideReason is required.');
    }

    const status = body.humanDecision === 'CONFIRMED_FRAUD' ? 'CONFIRMED_FRAUD' : 'CLEARED';
    const updated = await this.prisma.fraudInvestigation.update({
      where: { id },
      data: {
        status,
        humanDecision: body.humanDecision,
        overrideReason: body.overrideReason,
        decidedById: user.id,
        decidedAt: new Date(),
      },
    });

    await this.auditService.recordActivity({
      userId: user.id,
      action: 'FRAUD_CASE_DECIDED',
      entityType: 'FraudInvestigation',
      entityId: id,
      metadata: { humanDecision: body.humanDecision, overrideReason: body.overrideReason },
    });

    return updated;
  }
}

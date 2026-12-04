import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { LedgerService } from './ledger.service';
import { ReverseJournalEntryDto, CreateBalancedAdjustmentDto } from './dto/ledger.dto';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Double-Entry Financial Ledger')
@ApiBearerAuth()
@Controller('api/v1/ledger')
@UseGuards(DynamicPermissionsGuard)
export class LedgerController {
  constructor(private readonly ledgerService: LedgerService) {}

  @Get('journals')
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'List all double-entry ledger journal vouchers with balanced lines and status' })
  listJournals() {
    return this.ledgerService.listJournals();
  }

  @Get('trial-balance')
  @RequirePermissions('ledger:read')
  @ApiOperation({ summary: 'Compute account-level trial balance and verify zero-sum double-entry invariant' })
  getTrialBalance() {
    return this.ledgerService.getTrialBalance();
  }

  @Post('journals/:id/reverse')
  @RequirePermissions('ledger:override')
  @ApiOperation({
    summary: 'Reverse a posted financial journal entry via an equal-and-opposite contra voucher (marks original VOIDED)',
  })
  reverseJournal(
    @Param('id') id: string,
    @Body() dto: ReverseJournalEntryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const journalId = id.includes(':') ? id.split(':')[0] : id;
    return this.ledgerService.reverseJournalEntry(journalId, dto.reason, user?.id || 'system');
  }

  @Post('journals/adjustments')
  @RequirePermissions('ledger:override')
  @ApiOperation({
    summary: 'Post a balanced multi-line adjusting journal entry (strictly enforces sum(Debits) === sum(Credits))',
  })
  createAdjustment(
    @Body() dto: CreateBalancedAdjustmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ledgerService.createBalancedJournalEntry({
      claimId: dto.claimId,
      claimNumber: dto.claimNumber,
      adjustedFromJournalId: dto.adjustedFromJournalId,
      description: dto.description,
      lines: dto.lines,
      postedById: user?.id || 'system',
    });
  }
}

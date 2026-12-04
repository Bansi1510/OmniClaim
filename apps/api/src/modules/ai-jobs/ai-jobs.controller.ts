import { Controller, Get, Post, Param, Query, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AiJobsService } from './ai-jobs.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Persistent AI Processing Jobs')
@ApiBearerAuth()
@Controller('api/v1/ai-jobs')
@UseGuards(DynamicPermissionsGuard)
export class AiJobsController {
  constructor(private readonly aiJobsService: AiJobsService) {}

  @Get()
  @RequirePermissions('claims:read')
  @ApiOperation({ summary: 'List persistent AI processing jobs and retry/dead-letter telemetry' })
  listJobs(@Query('claimId') claimId?: string) {
    return this.aiJobsService.listJobs(claimId);
  }

  @Post('claims/:claimId/enqueue')
  @RequirePermissions('claims:update')
  @ApiOperation({ summary: 'Enqueue a persistent, idempotent AI processing job for a claim' })
  enqueueClaimJob(
    @Param('claimId') claimId: string,
    @Body() body: { evidenceIds?: string[]; idempotencyKey?: string; modelVersion?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.aiJobsService.enqueueClaimAnalysis({
      claimId,
      evidenceIds: body?.evidenceIds,
      idempotencyKey: body?.idempotencyKey,
      modelVersion: body?.modelVersion,
      userId: user.id,
    });
  }

  @Post(':id/retry')
  @RequirePermissions('claims:update')
  @ApiOperation({ summary: 'Manually retry a failed or dead-letter AI processing job' })
  retryJob(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.aiJobsService.manualRetryJob(id, user.id);
  }
}

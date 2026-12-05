import { Controller, Get, Post, Query, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AnalyticsService, AnalyticsFilterQuery } from './analytics.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Analytics & Reporting')
@ApiBearerAuth()
@Controller('api/v1/analytics')
@UseGuards(DynamicPermissionsGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('dashboard')
  @RequirePermissions('analytics:read')
  @ApiOperation({ summary: 'Get aggregated executive, claims, policy, financial, fraud, and AI KPIs' })
  getDashboard(@Query() query: AnalyticsFilterQuery) {
    return this.analyticsService.getDashboardAnalytics(query);
  }

  @Get('exports')
  @RequirePermissions('analytics:read')
  @ApiOperation({ summary: 'List report export job history' })
  listExports() {
    return this.analyticsService.listExportJobs();
  }

  @Post('exports')
  @RequirePermissions('analytics:export')
  @ApiOperation({ summary: 'Generate and audit a permission-scoped CSV, XLSX, or PDF report export' })
  createExport(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { reportType: string; format: 'CSV' | 'XLSX' | 'PDF'; filters?: AnalyticsFilterQuery },
  ) {
    return this.analyticsService.createExportJob(user.id, body);
  }
}

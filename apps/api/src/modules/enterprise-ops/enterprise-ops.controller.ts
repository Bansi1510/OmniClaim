import { Controller, Get, Post, Patch, Param, Query, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EnterpriseOpsService } from './enterprise-ops.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Enterprise Search, Governance, Imports & Observability')
@ApiBearerAuth()
@Controller('api/v1')
@UseGuards(DynamicPermissionsGuard)
export class EnterpriseOpsController {
  constructor(private readonly service: EnterpriseOpsService) {}

  @Get('search')
  globalSearch(@Query('q') q: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.globalSearch(q, user.permissions || [], Boolean(user.isSuperAdmin));
  }

  @Get('governance/feature-flags')
  @RequirePermissions('governance:manage')
  listFlags() {
    return this.service.listFeatureFlags();
  }

  @Post('governance/feature-flags')
  @RequirePermissions('governance:manage')
  upsertFlag(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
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
    return this.service.upsertFeatureFlag(user.id, body);
  }

  @Patch('governance/feature-flags/:key')
  @RequirePermissions('governance:manage')
  toggleFlag(
    @Param('key') key: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { isEnabled: boolean; name?: string },
  ) {
    return this.service.upsertFeatureFlag(user.id, {
      key,
      name: body.name || key,
      isEnabled: body.isEnabled,
    });
  }

  @Get('governance/config-history')
  @RequirePermissions('governance:manage')
  listConfigHistory() {
    return this.service.listConfigHistory();
  }

  @Post('governance/config-rollback/:id')
  @RequirePermissions('governance:manage')
  rollbackConfig(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.rollbackConfig(id, user.id);
  }

  @Get('governance/retention')
  @RequirePermissions('governance:manage')
  getRetentionSummary() {
    return this.service.getRetentionSummary();
  }

  @Get('imports')
  @RequirePermissions('imports:manage')
  listImports() {
    return this.service.listImports();
  }

  @Post('imports/validate')
  @RequirePermissions('imports:manage')
  validateImport(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { entityType: 'PARTS' | 'GARAGES'; fileName: string; rows: Array<Record<string, any>> },
  ) {
    return this.service.validateImport(user.id, body);
  }

  @Post('imports/:id/commit')
  @RequirePermissions('imports:manage')
  commitImport(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { rows: Array<Record<string, any>> },
  ) {
    return this.service.commitImport(id, user.id, body.rows || []);
  }

  @Get('observability/metrics')
  @RequirePermissions('observability:read')
  getObservability() {
    return this.service.getObservabilityMetrics();
  }
}

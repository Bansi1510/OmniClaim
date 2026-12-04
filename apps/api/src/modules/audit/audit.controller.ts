import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { AuditService } from './audit.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';

class ArchiveAuditLogsDto {
  @ApiPropertyOptional({
    example: 365,
    description: 'Archive unarchived logs older than N days (minimum 90 days). If omitted, archives only logs past retentionUntil.',
  })
  @IsOptional()
  @IsInt()
  @Min(90)
  olderThanDays?: number;
}

@ApiTags('Global HTTP Activity & Change Audit Logs')
@ApiBearerAuth()
@Controller('api/v1/audit')
@UseGuards(DynamicPermissionsGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('logs')
  @RequirePermissions('audit:read')
  @ApiOperation({
    summary: 'Query all tracked HTTP requests (GET/POST/PUT/PATCH/DELETE) with actor & old->new field diffs',
  })
  @ApiQuery({ name: 'method', required: false, example: 'PATCH' })
  @ApiQuery({ name: 'module', required: false, example: 'POLICIES' })
  @ApiQuery({ name: 'username', required: false, example: 'superadmin' })
  @ApiQuery({ name: 'entityType', required: false, example: 'Policy' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'statusGroup', required: false, enum: ['ALL', 'SUCCESS', 'ERROR'] })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'includeArchived', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getActivityLogs(
    @Query('method') method?: string,
    @Query('module') module?: string,
    @Query('username') username?: string,
    @Query('entityType') entityType?: string,
    @Query('search') search?: string,
    @Query('statusGroup') statusGroup?: 'ALL' | 'SUCCESS' | 'ERROR',
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('includeArchived') includeArchived?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const parsedPage = page !== undefined && page !== '' ? Number(page) : 1;
    const parsedLimit = limit !== undefined && limit !== '' ? Number(limit) : 50;
    return this.auditService.queryLogs({
      method,
      module,
      username,
      entityType,
      search,
      statusGroup,
      fromDate,
      toDate,
      includeArchived: includeArchived === 'true' || includeArchived === '1',
      page: Number.isFinite(parsedPage) ? parsedPage : 1,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : 50,
    });
  }

  @Get('stats')
  @RequirePermissions('audit:read')
  @ApiOperation({ summary: 'Real-time HTTP audit breakdown by method, module, errors, and average latency' })
  getAuditStats() {
    return this.auditService.getStats();
  }

  @Get('integrity/verify')
  @RequirePermissions('audit:read')
  @ApiOperation({
    summary: 'Cryptographically verify the SHA-256 tamper-evident hash chain across SystemActivityAuditLog & SecurityAuditLog',
  })
  verifyIntegrity() {
    return this.auditService.verifyAuditIntegrity();
  }

  @Post('retention/archive')
  @RequirePermissions('superadmin:access')
  @ApiOperation({
    summary: 'Mark retention-eligible audit logs as archived without deleting any audit records (Super Admin only)',
  })
  archiveExpiredLogs(@Body() dto: ArchiveAuditLogsDto) {
    return this.auditService.archiveExpiredLogs(dto?.olderThanDays);
  }

  @Get('logs/:id')
  @RequirePermissions('audit:read')
  @ApiOperation({ summary: 'Inspect complete detail and old->new JSON diff of a single audit log entry' })
  getActivityLogDetail(@Param('id') id: string) {
    return this.auditService.getLogById(id);
  }
}

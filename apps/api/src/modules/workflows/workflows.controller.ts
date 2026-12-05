import { Controller, Get, Post, Patch, Param, Query, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { WorkflowsService } from './workflows.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Workflow Automation Engine')
@ApiBearerAuth()
@Controller('api/v1/workflows')
@UseGuards(DynamicPermissionsGuard)
export class WorkflowsController {
  constructor(private readonly workflowsService: WorkflowsService) {}

  @Get('definitions')
  @RequirePermissions('workflows:manage')
  @ApiOperation({ summary: 'List configurable workflow definitions' })
  listDefinitions() {
    return this.workflowsService.listDefinitions();
  }

  @Post('definitions')
  @RequirePermissions('workflows:manage')
  @ApiOperation({ summary: 'Create a configurable multi-stage workflow definition' })
  createDefinition(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      name: string;
      workflowType: string;
      triggerEvent: string;
      conditionsJson?: Record<string, unknown>;
      stagesJson: Array<{ stage: number; name: string; roleSlug: string }>;
      slaHours?: number;
      escalationRoleSlug?: string;
    },
  ) {
    return this.workflowsService.createDefinition(user.id, body);
  }

  @Patch('definitions/:id/toggle')
  @RequirePermissions('workflows:manage')
  @ApiOperation({ summary: 'Activate or deactivate a workflow definition' })
  toggleDefinition(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
  ) {
    return this.workflowsService.toggleDefinition(user.id, id, Boolean(body.isActive));
  }

  @Get('executions')
  @RequirePermissions('workflows:manage')
  @ApiOperation({ summary: 'List workflow execution instances and SLA status' })
  listExecutions(@Query('status') status?: string) {
    return this.workflowsService.listExecutions(status);
  }

  @Post('executions/trigger')
  @RequirePermissions('workflows:manage')
  @ApiOperation({ summary: 'Idempotently trigger a workflow execution for a claim or policy' })
  triggerExecution(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { workflowId: string; entityType: string; entityId: string; idempotencyKey?: string },
  ) {
    return this.workflowsService.triggerExecution(user.id, body);
  }

  @Post('executions/:id/action')
  @RequirePermissions('workflows:approve')
  @ApiOperation({ summary: 'Approve, reject, escalate, or reassign a running workflow stage' })
  advanceExecution(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body()
    body: {
      action: 'APPROVE' | 'REJECT' | 'ESCALATE' | 'REASSIGN';
      reason: string;
      assignToUserId?: string;
      assignToRoleSlug?: string;
    },
  ) {
    return this.workflowsService.advanceExecution(user.id, id, body);
  }
}

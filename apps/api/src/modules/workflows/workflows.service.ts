import { Injectable, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class WorkflowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listDefinitions() {
    return this.prisma.workflowDefinition.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async createDefinition(
    userId: string,
    dto: {
      name: string;
      workflowType: string;
      triggerEvent: string;
      conditionsJson?: Record<string, unknown>;
      stagesJson: Array<{ stage: number; name: string; roleSlug: string }>;
      slaHours?: number;
      escalationRoleSlug?: string;
    },
  ) {
    if (!dto.name || !dto.workflowType || !Array.isArray(dto.stagesJson) || dto.stagesJson.length === 0) {
      throw new BadRequestException('name, workflowType, and at least one stage are required.');
    }
    const existing = await this.prisma.workflowDefinition.findUnique({ where: { name: dto.name } });
    if (existing) {
      throw new ConflictException(`Workflow '${dto.name}' already exists.`);
    }

    const def = await this.prisma.workflowDefinition.create({
      data: {
        name: dto.name,
        workflowType: dto.workflowType,
        triggerEvent: dto.triggerEvent,
        conditionsJson: (dto.conditionsJson || {}) as any,
        stagesJson: dto.stagesJson as any,
        slaHours: Number(dto.slaHours || 24),
        escalationRoleSlug: dto.escalationRoleSlug || 'SUPER_ADMIN',
        createdById: userId,
      },
    });

    await this.auditService.recordActivity({
      userId,
      action: 'WORKFLOW_DEFINITION_CREATED',
      entityType: 'WorkflowDefinition',
      entityId: def.id,
      metadata: { name: def.name, workflowType: def.workflowType },
    });

    return def;
  }

  async toggleDefinition(userId: string, id: string, isActive: boolean) {
    const def = await this.prisma.workflowDefinition.update({
      where: { id },
      data: { isActive },
    });
    await this.auditService.recordActivity({
      userId,
      action: isActive ? 'WORKFLOW_ENABLED' : 'WORKFLOW_DISABLED',
      entityType: 'WorkflowDefinition',
      entityId: def.id,
    });
    return def;
  }

  async listExecutions(status?: string) {
    return this.prisma.workflowExecution.findMany({
      where: status ? { status } : {},
      include: { workflow: { select: { name: true, workflowType: true, stagesJson: true, slaHours: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async triggerExecution(
    userId: string,
    dto: { workflowId: string; entityType: string; entityId: string; idempotencyKey?: string },
  ) {
    const idempotencyKey = dto.idempotencyKey || `${dto.workflowId}:${dto.entityType}:${dto.entityId}`;
    const existing = await this.prisma.workflowExecution.findUnique({ where: { idempotencyKey } });
    if (existing) {
      return { deduplicated: true, execution: existing };
    }

    const workflow = await this.prisma.workflowDefinition.findUnique({ where: { id: dto.workflowId } });
    if (!workflow || !workflow.isActive) {
      throw new BadRequestException('Active workflow definition not found.');
    }

    const stages = Array.isArray(workflow.stagesJson) ? (workflow.stagesJson as any[]) : [];
    const firstStage = stages[0] || { stage: 1, name: 'Initial Review', roleSlug: 'CLAIMS_ADJUSTER' };
    const slaDeadlineAt = new Date(Date.now() + workflow.slaHours * 3600 * 1000);

    const execution = await this.prisma.workflowExecution.create({
      data: {
        workflowId: workflow.id,
        entityType: dto.entityType,
        entityId: dto.entityId,
        idempotencyKey,
        currentStage: 1,
        status: 'RUNNING',
        assignedRoleSlug: firstStage.roleSlug,
        slaDeadlineAt,
        historyJson: [
          {
            stage: 1,
            action: 'STARTED',
            actorId: userId,
            reason: `Triggered workflow '${workflow.name}'`,
            timestamp: new Date().toISOString(),
          },
        ] as any,
      },
    });

    await this.auditService.recordActivity({
      userId,
      action: 'WORKFLOW_EXECUTION_STARTED',
      entityType: 'WorkflowExecution',
      entityId: execution.id,
      metadata: { entityType: dto.entityType, entityId: dto.entityId },
    });

    return { deduplicated: false, execution };
  }

  async advanceExecution(
    userId: string,
    executionId: string,
    dto: { action: 'APPROVE' | 'REJECT' | 'ESCALATE' | 'REASSIGN'; reason: string; assignToUserId?: string; assignToRoleSlug?: string },
  ) {
    const execution = await this.prisma.workflowExecution.findUnique({
      where: { id: executionId },
      include: { workflow: true },
    });
    if (!execution) throw new NotFoundException('Workflow execution not found.');
    if (!['RUNNING', 'ESCALATED'].includes(execution.status)) {
      throw new BadRequestException(`Cannot transition workflow execution in status '${execution.status}'.`);
    }

    const stages = Array.isArray(execution.workflow.stagesJson) ? (execution.workflow.stagesJson as any[]) : [];
    const history = Array.isArray(execution.historyJson) ? [...(execution.historyJson as any[])] : [];
    const entry = {
      stage: execution.currentStage,
      action: dto.action,
      actorId: userId,
      reason: dto.reason || dto.action,
      timestamp: new Date().toISOString(),
    };
    history.push(entry);

    let nextStage = execution.currentStage;
    let nextStatus = execution.status;
    let nextRole = execution.assignedRoleSlug;
    let nextUser = execution.assignedUserId;

    if (dto.action === 'REJECT') {
      nextStatus = 'REJECTED';
    } else if (dto.action === 'ESCALATE') {
      nextStatus = 'ESCALATED';
      nextRole = execution.workflow.escalationRoleSlug;
    } else if (dto.action === 'REASSIGN') {
      nextRole = dto.assignToRoleSlug || nextRole;
      nextUser = dto.assignToUserId || nextUser;
    } else if (dto.action === 'APPROVE') {
      if (execution.currentStage >= stages.length) {
        nextStatus = 'COMPLETED';
      } else {
        nextStage = execution.currentStage + 1;
        nextStatus = 'RUNNING';
        nextRole = stages[nextStage - 1]?.roleSlug || nextRole;
        nextUser = null;
      }
    }

    const updated = await this.prisma.workflowExecution.update({
      where: { id: executionId },
      data: {
        currentStage: nextStage,
        status: nextStatus,
        assignedRoleSlug: nextRole,
        assignedUserId: nextUser,
        historyJson: history as any,
      },
    });

    await this.auditService.recordActivity({
      userId,
      action: `WORKFLOW_${dto.action}`,
      entityType: 'WorkflowExecution',
      entityId: updated.id,
      metadata: { nextStage, nextStatus, reason: dto.reason },
    });

    return updated;
  }
}

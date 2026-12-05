import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

const SENSITIVE_VAR_PATTERN = /(password|token|secret|cookie|privateKey)/i;

@Injectable()
export class CommunicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listTemplates() {
    return this.prisma.notificationTemplate.findMany({ orderBy: [{ eventKey: 'asc' }, { language: 'asc' }] });
  }

  async upsertTemplate(
    userId: string,
    dto: {
      eventKey: string;
      channel: 'IN_APP' | 'EMAIL' | 'SMS' | 'PUSH';
      language: 'en' | 'gu' | 'hi';
      subject: string;
      bodyTemplate: string;
      variablesJson?: string[];
      isActive?: boolean;
    },
  ) {
    const template = await this.prisma.notificationTemplate.upsert({
      where: {
        eventKey_channel_language: {
          eventKey: dto.eventKey,
          channel: dto.channel,
          language: dto.language || 'en',
        },
      },
      update: {
        subject: dto.subject,
        bodyTemplate: dto.bodyTemplate,
        variablesJson: (dto.variablesJson || []) as any,
        isActive: dto.isActive ?? true,
      },
      create: {
        eventKey: dto.eventKey,
        channel: dto.channel,
        language: dto.language || 'en',
        subject: dto.subject,
        bodyTemplate: dto.bodyTemplate,
        variablesJson: (dto.variablesJson || []) as any,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditService.recordActivity({
      userId,
      action: 'NOTIFICATION_TEMPLATE_UPSERTED',
      entityType: 'NotificationTemplate',
      entityId: template.id,
      metadata: { eventKey: template.eventKey, channel: template.channel, language: template.language },
    });

    return template;
  }

  async listDeliveries() {
    return this.prisma.notificationDelivery.findMany({
      include: { template: { select: { eventKey: true, channel: true, language: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  private renderTemplate(tpl: string, vars: Record<string, string>) {
    return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => {
      if (SENSITIVE_VAR_PATTERN.test(k)) return '[REDACTED]';
      return vars[k] !== undefined ? String(vars[k]) : `{{${k}}}`;
    });
  }

  async dispatchNotification(
    actorId: string,
    dto: {
      recipientUserId: string;
      eventKey: string;
      channel: 'IN_APP' | 'EMAIL' | 'SMS' | 'PUSH';
      language?: 'en' | 'gu' | 'hi';
      variables?: Record<string, string>;
      idempotencyKey?: string;
    },
  ) {
    for (const k of Object.keys(dto.variables || {})) {
      if (SENSITIVE_VAR_PATTERN.test(k)) {
        throw new BadRequestException(`Sensitive variable '${k}' cannot be included in notifications.`);
      }
    }

    const idempotencyKey =
      dto.idempotencyKey || `${dto.recipientUserId}:${dto.eventKey}:${dto.channel}:${Date.now()}`;
    const existing = await this.prisma.notificationDelivery.findUnique({ where: { idempotencyKey } });
    if (existing) {
      return { deduplicated: true, delivery: existing };
    }

    const lang = dto.language || 'en';
    const template =
      (await this.prisma.notificationTemplate.findUnique({
        where: { eventKey_channel_language: { eventKey: dto.eventKey, channel: dto.channel, language: lang } },
      })) ||
      (await this.prisma.notificationTemplate.findUnique({
        where: { eventKey_channel_language: { eventKey: dto.eventKey, channel: dto.channel, language: 'en' } },
      }));

    const renderedTitle = template
      ? this.renderTemplate(template.subject, dto.variables || {})
      : dto.eventKey;
    const renderedBody = template
      ? this.renderTemplate(template.bodyTemplate, dto.variables || {})
      : `${dto.eventKey} notification`;

    if (dto.channel === 'IN_APP') {
      await this.prisma.notification.create({
        data: {
          userId: dto.recipientUserId,
          title: renderedTitle,
          message: renderedBody,
          type: 'INFO',
        },
      });
    }

    const delivery = await this.prisma.notificationDelivery.create({
      data: {
        templateId: template?.id || null,
        recipientUserId: dto.recipientUserId,
        channel: dto.channel,
        eventKey: dto.eventKey,
        idempotencyKey,
        payloadJson: { title: renderedTitle, message: renderedBody } as any,
        status: 'SENT',
        attempts: 1,
        sentAt: new Date(),
      },
    });

    await this.auditService.recordActivity({
      userId: actorId,
      action: 'NOTIFICATION_DISPATCHED',
      entityType: 'NotificationDelivery',
      entityId: delivery.id,
      metadata: { channel: dto.channel, eventKey: dto.eventKey, recipientUserId: dto.recipientUserId },
    });

    return { deduplicated: false, delivery };
  }

  async retryDelivery(actorId: string, id: string) {
    const existing = await this.prisma.notificationDelivery.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Notification delivery not found.');
    const updated = await this.prisma.notificationDelivery.update({
      where: { id },
      data: { status: 'SENT', attempts: existing.attempts + 1, providerError: null, sentAt: new Date() },
    });
    await this.auditService.recordActivity({
      userId: actorId,
      action: 'NOTIFICATION_RETRIED',
      entityType: 'NotificationDelivery',
      entityId: id,
    });
    return updated;
  }
}

import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private assertSafeWebhookUrl(rawUrl: string) {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new BadRequestException('Invalid webhook URL format.');
    }
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      throw new BadRequestException('Webhook URL must use http or https.');
    }
    const host = parsed.hostname.toLowerCase();
    const blocked =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.internal') ||
      host.endsWith('.local');

    if (blocked) {
      throw new BadRequestException(`SSRF protection: destination host '${host}' is not allowed.`);
    }
  }

  listApiKeys() {
    return this.prisma.apiKey.findMany({
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        permissionsJson: true,
        rateLimitPerMin: true,
        isActive: true,
        lastUsedAt: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createApiKey(
    userId: string,
    body: { name: string; permissions: string[]; rateLimitPerMin?: number; expiresInDays?: number },
  ) {
    if (!body.name) throw new BadRequestException('API key name is required.');
    const rawSecret = `oc_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = rawSecret.slice(0, 14);
    const keyHash = crypto.createHash('sha256').update(rawSecret).digest('hex');

    const expiresAt = body.expiresInDays
      ? new Date(Date.now() + body.expiresInDays * 86400 * 1000)
      : null;

    const record = await this.prisma.apiKey.create({
      data: {
        name: body.name,
        keyPrefix,
        keyHash,
        permissionsJson: body.permissions || ['analytics:read'],
        rateLimitPerMin: body.rateLimitPerMin ?? 120,
        expiresAt,
        createdById: userId,
      },
    });

    await this.auditService.recordActivity({
      userId,
      action: 'API_KEY_CREATED',
      entityType: 'ApiKey',
      entityId: record.id,
      metadata: { name: record.name, keyPrefix },
    });

    return {
      id: record.id,
      name: record.name,
      keyPrefix: record.keyPrefix,
      plaintextKeyOnce: rawSecret,
      permissions: record.permissionsJson,
      expiresAt: record.expiresAt,
    };
  }

  async revokeApiKey(id: string, userId: string) {
    const existing = await this.prisma.apiKey.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('API key not found.');

    const updated = await this.prisma.apiKey.update({
      where: { id },
      data: { isActive: false, revokedAt: new Date() },
    });

    await this.auditService.recordActivity({
      userId,
      action: 'API_KEY_REVOKED',
      entityType: 'ApiKey',
      entityId: id,
    });
    return { revoked: true, id: updated.id };
  }

  listWebhooks() {
    return this.prisma.webhookEndpoint.findMany({
      select: {
        id: true,
        name: true,
        url: true,
        eventsJson: true,
        isActive: true,
        maxRetries: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createWebhook(
    userId: string,
    body: { name: string; url: string; events: string[]; maxRetries?: number },
  ) {
    if (!body.name || !body.url) throw new BadRequestException('name and url are required.');
    this.assertSafeWebhookUrl(body.url);

    const signingSecret = `whsec_${crypto.randomBytes(20).toString('hex')}`;
    const secretHash = crypto.createHash('sha256').update(signingSecret).digest('hex');

    const endpoint = await this.prisma.webhookEndpoint.create({
      data: {
        name: body.name,
        url: body.url,
        eventsJson: body.events || ['claim.settled'],
        secretHash,
        maxRetries: body.maxRetries ?? 3,
        createdById: userId,
      },
    });

    await this.auditService.recordActivity({
      userId,
      action: 'WEBHOOK_ENDPOINT_CREATED',
      entityType: 'WebhookEndpoint',
      entityId: endpoint.id,
      metadata: { name: endpoint.name, url: endpoint.url },
    });

    return {
      id: endpoint.id,
      name: endpoint.name,
      url: endpoint.url,
      eventsJson: endpoint.eventsJson,
      signingSecretOnce: signingSecret,
    };
  }

  listWebhookDeliveries() {
    return this.prisma.webhookDelivery.findMany({
      include: { endpoint: { select: { name: true, url: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async dispatchWebhook(
    endpointId: string,
    userId: string,
    body: { eventType: string; payload: Record<string, any>; idempotencyKey?: string },
  ) {
    const endpoint = await this.prisma.webhookEndpoint.findUnique({ where: { id: endpointId } });
    if (!endpoint || !endpoint.isActive) {
      throw new NotFoundException('Active webhook endpoint not found.');
    }
    this.assertSafeWebhookUrl(endpoint.url);

    const idempotencyKey =
      body.idempotencyKey || `${endpointId}:${body.eventType}:${Date.now()}`;
    const existing = await this.prisma.webhookDelivery.findUnique({ where: { idempotencyKey } });
    if (existing) return { deduplicated: true, delivery: existing };

    const signature = crypto
      .createHmac('sha256', endpoint.secretHash)
      .update(JSON.stringify(body.payload || {}))
      .digest('hex');

    let status = 'QUEUED';
    let responseStatus: number | null = null;
    let lastError: string | null = null;
    let deliveredAt: Date | null = null;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-OmniClaim-Event': body.eventType,
          'X-OmniClaim-Signature': `sha256=${signature}`,
          'X-Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(body.payload || {}),
        signal: controller.signal,
      });
      clearTimeout(timer);
      responseStatus = res.status;
      if (res.ok) {
        status = 'DELIVERED';
        deliveredAt = new Date();
      } else {
        status = 'FAILED';
        lastError = `HTTP ${res.status}`;
      }
    } catch (err) {
      status = 'FAILED';
      lastError = (err as Error).message;
    }

    const delivery = await this.prisma.webhookDelivery.create({
      data: {
        endpointId,
        eventType: body.eventType,
        idempotencyKey,
        payloadJson: body.payload || {},
        status,
        attempts: 1,
        responseStatus,
        lastError,
        deliveredAt,
        nextRetryAt: status === 'FAILED' ? new Date(Date.now() + 60_000) : null,
      },
    });

    await this.auditService.recordActivity({
      userId,
      action: `WEBHOOK_DISPATCH_${status}`,
      entityType: 'WebhookDelivery',
      entityId: delivery.id,
      metadata: { endpointId, eventType: body.eventType, responseStatus },
    });

    return { deduplicated: false, delivery };
  }

  async retryWebhookDelivery(deliveryId: string, userId: string) {
    const existing = await this.prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: true },
    });
    if (!existing) throw new NotFoundException('Webhook delivery not found.');
    const nextAttempt = existing.attempts + 1;
    const isDead = nextAttempt >= (existing.endpoint?.maxRetries ?? 3);

    return this.prisma.webhookDelivery.update({
      where: { id: deliveryId },
      data: {
        attempts: nextAttempt,
        status: isDead ? 'DEAD_LETTER' : 'QUEUED',
        nextRetryAt: isDead ? null : new Date(Date.now() + nextAttempt * 60_000),
        lastError: isDead ? `${existing.lastError || 'Failed'} (moved to DEAD_LETTER by retry)` : existing.lastError,
      },
    });
  }
}

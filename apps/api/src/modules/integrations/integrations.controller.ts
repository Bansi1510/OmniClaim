import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IntegrationsService } from './integrations.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('API Key & Outbound Webhook Management')
@ApiBearerAuth()
@Controller('api/v1/integrations')
@UseGuards(DynamicPermissionsGuard)
export class IntegrationsController {
  constructor(private readonly service: IntegrationsService) {}

  @Get('api-keys')
  @RequirePermissions('integrations:manage')
  listApiKeys() {
    return this.service.listApiKeys();
  }

  @Post('api-keys')
  @RequirePermissions('integrations:manage')
  createApiKey(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { name: string; permissions: string[]; rateLimitPerMin?: number; expiresInDays?: number },
  ) {
    return this.service.createApiKey(user.id, body);
  }

  @Post('api-keys/:id/revoke')
  @RequirePermissions('integrations:manage')
  revokeApiKey(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.revokeApiKey(id, user.id);
  }

  @Get('webhooks')
  @RequirePermissions('integrations:manage')
  listWebhooks() {
    return this.service.listWebhooks();
  }

  @Post('webhooks')
  @RequirePermissions('integrations:manage')
  createWebhook(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { name: string; url: string; events: string[]; maxRetries?: number },
  ) {
    return this.service.createWebhook(user.id, body);
  }

  @Get('webhooks/deliveries')
  @RequirePermissions('integrations:manage')
  listDeliveries() {
    return this.service.listWebhookDeliveries();
  }

  @Post('webhooks/:endpointId/dispatch')
  @RequirePermissions('integrations:manage')
  dispatchWebhook(
    @Param('endpointId') endpointId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { eventType: string; payload: Record<string, any>; idempotencyKey?: string },
  ) {
    return this.service.dispatchWebhook(endpointId, user.id, body);
  }

  @Post('webhooks/deliveries/:id/retry')
  @RequirePermissions('integrations:manage')
  retryDelivery(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.retryWebhookDelivery(id, user.id);
  }
}

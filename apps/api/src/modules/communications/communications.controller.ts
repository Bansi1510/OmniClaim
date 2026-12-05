import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CommunicationsService } from './communications.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Customer Communication Center')
@ApiBearerAuth()
@Controller('api/v1/communications')
@UseGuards(DynamicPermissionsGuard)
export class CommunicationsController {
  constructor(private readonly commsService: CommunicationsService) {}

  @Get('templates')
  @RequirePermissions('communications:manage')
  @ApiOperation({ summary: 'List notification templates across IN_APP, EMAIL, SMS, PUSH and languages' })
  listTemplates() {
    return this.commsService.listTemplates();
  }

  @Post('templates')
  @RequirePermissions('communications:manage')
  @ApiOperation({ summary: 'Create or update a multilingual notification template' })
  upsertTemplate(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      eventKey: string;
      channel: 'IN_APP' | 'EMAIL' | 'SMS' | 'PUSH';
      language: 'en' | 'gu' | 'hi';
      subject: string;
      bodyTemplate: string;
      variablesJson?: string[];
      isActive?: boolean;
    },
  ) {
    return this.commsService.upsertTemplate(user.id, body);
  }

  @Get('deliveries')
  @RequirePermissions('communications:manage')
  @ApiOperation({ summary: 'List notification delivery status and error history' })
  listDeliveries() {
    return this.commsService.listDeliveries();
  }

  @Post('dispatch')
  @RequirePermissions('communications:manage')
  @ApiOperation({ summary: 'Dispatch an idempotent template-rendered notification' })
  dispatch(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      recipientUserId: string;
      eventKey: string;
      channel: 'IN_APP' | 'EMAIL' | 'SMS' | 'PUSH';
      language?: 'en' | 'gu' | 'hi';
      variables?: Record<string, string>;
      idempotencyKey?: string;
    },
  ) {
    return this.commsService.dispatchNotification(user.id, body);
  }

  @Post('deliveries/:id/retry')
  @RequirePermissions('communications:manage')
  @ApiOperation({ summary: 'Manually retry a failed notification delivery' })
  retry(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.commsService.retryDelivery(user.id, id);
  }
}

import { Controller, Get, Patch, Post, Param, Query, Sse, UseGuards, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import { NotificationsService } from './notifications.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Persistent Notifications')
@ApiBearerAuth()
@Controller('api/v1/notifications')
@UseGuards(DynamicPermissionsGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List notifications and unread count for authenticated user' })
  async list(@CurrentUser() user: AuthenticatedUser, @Query('take') take?: string) {
    if (!user?.id) throw new UnauthorizedException();
    const limit = take ? Math.min(100, Math.max(1, Number(take))) : 40;
    return this.notificationsService.listForUser(user.id, limit);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a single notification as read' })
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    if (!user?.id) throw new UnauthorizedException();
    return this.notificationsService.markRead(user.id, id);
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    if (!user?.id) throw new UnauthorizedException();
    return this.notificationsService.markAllRead(user.id);
  }

  @Sse('stream')
  @ApiOperation({ summary: 'Real-time SSE stream of user notifications' })
  stream(@CurrentUser() user: AuthenticatedUser): Observable<MessageEvent> {
    if (!user?.id) throw new UnauthorizedException();
    return this.notificationsService.subscribeUser(user.id);
  }
}

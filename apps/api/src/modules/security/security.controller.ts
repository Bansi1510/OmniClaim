import { Controller, Get, Post, Param, UseGuards, NotFoundException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Security & Session Monitoring')
@ApiBearerAuth()
@Controller('api/v1/security')
@UseGuards(DynamicPermissionsGuard)
export class SecurityController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get('sessions')
  @RequirePermissions('security:sessions_read')
  async listSessions() {
    return this.prisma.refreshToken.findMany({
      where: { revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        userId: true,
        ipAddress: true,
        userAgent: true,
        expiresAt: true,
        createdAt: true,
        user: { select: { username: true, fullName: true, email: true, isSuperAdmin: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  @Post('sessions/:id/revoke')
  @RequirePermissions('security:sessions_revoke')
  async revokeSession(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    const existing = await this.prisma.refreshToken.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Session not found.');

    await this.prisma.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    await this.auditService.recordActivity({
      userId: actor.id,
      action: 'SESSION_REVOKED_BY_ADMIN',
      entityType: 'RefreshToken',
      entityId: id,
      metadata: { targetUserId: existing.userId },
    });

    return { revoked: true, sessionId: id };
  }

  @Get('events')
  @RequirePermissions('security:sessions_read')
  listSecurityEvents() {
    return this.prisma.securityAuditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
  }
}

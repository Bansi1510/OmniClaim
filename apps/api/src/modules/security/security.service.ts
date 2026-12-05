import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class SecurityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listActiveSessions(requesterId: string, canViewAll: boolean) {
    const where: any = { revokedAt: null, expiresAt: { gt: new Date() } };
    if (!canViewAll) {
      where.userId = requesterId;
    }

    return this.prisma.refreshToken.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        userId: true,
        ipAddress: true,
        userAgent: true,
        expiresAt: true,
        createdAt: true,
        user: { select: { username: true, fullName: true, email: true } },
      },
    });
  }

  async revokeSession(actorId: string, sessionId: string, canRevokeAny: boolean) {
    const token = await this.prisma.refreshToken.findUnique({ where: { id: sessionId } });
    if (!token) throw new NotFoundException('Active session not found.');
    if (!canRevokeAny && token.userId !== actorId) {
      throw new ForbiddenException('You can only revoke your own sessions.');
    }

    const updated = await this.prisma.refreshToken.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    await this.auditService.recordActivity({
      userId: actorId,
      action: 'SESSION_REVOKED',
      entityType: 'RefreshToken',
      entityId: sessionId,
      metadata: { targetUserId: token.userId, ipAddress: token.ipAddress },
    });

    return { revoked: true, id: updated.id };
  }

  async listSecurityEvents() {
    return this.prisma.securityAuditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 150,
      select: {
        id: true,
        sequenceNo: true,
        targetUserId: true,
        actorIdentifier: true,
        eventType: true,
        platform: true,
        ipAddress: true,
        userAgent: true,
        metadata: true,
        createdAt: true,
      },
    });
  }
}

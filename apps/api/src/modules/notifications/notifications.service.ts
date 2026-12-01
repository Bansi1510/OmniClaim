import { Injectable, Logger } from '@nestjs/common';
import { Subject, Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import { PrismaService } from '../prisma/prisma.service';

export interface NotificationEventPayload {
  userId: string;
  roleSlug?: string;
  type: string;
  title: string;
  message: string;
  linkUrl?: string;
  dedupKey?: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly stream$ = new Subject<{ userId: string; data: any }>();

  constructor(private readonly prisma: PrismaService) {}

  async create(payload: NotificationEventPayload) {
    try {
      if (payload.dedupKey) {
        const existing = await this.prisma.notification.findUnique({
          where: { dedupKey: payload.dedupKey },
        });
        if (existing) return existing;
      }

      const created = await this.prisma.notification.create({
        data: {
          userId: payload.userId,
          roleSlug: payload.roleSlug,
          type: payload.type,
          title: payload.title,
          message: payload.message,
          linkUrl: payload.linkUrl,
          dedupKey: payload.dedupKey,
          metadata: payload.metadata ?? undefined,
        },
      });

      this.stream$.next({ userId: payload.userId, data: created });
      return created;
    } catch (err) {
      this.logger.warn(`Notification dispatch failed: ${(err as Error).message}`);
      return null;
    }
  }

  async listForUser(userId: string, take = 40) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take,
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);
    return { items, unreadCount };
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
    return { success: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  }

  subscribeUser(userId: string): Observable<MessageEvent> {
    return this.stream$.pipe(
      filter((ev) => ev.userId === userId),
      map((ev) => ({ data: ev.data }) as MessageEvent),
    );
  }
}

import * as crypto from 'crypto';

/**
 * Deterministic canonical SHA-256 hash-chain helpers matching PostgreSQL Phase 0 backfill.
 */
export function computeSystemActivityAuditHash(row: {
  sequenceNo: number;
  previousHash: string;
  id: string;
  method: string;
  path: string;
  module: string;
  entityType?: string | null;
  entityId?: string | null;
  action: string;
  statusCode: number;
  success: boolean;
  userId?: string | null;
  username?: string | null;
  isMasterLogin: boolean;
  createdAt: Date;
}): string {
  const canonical = [
    String(row.sequenceNo),
    row.previousHash,
    row.id,
    row.method,
    row.path,
    row.module,
    row.entityType ?? '',
    row.entityId ?? '',
    row.action,
    String(row.statusCode),
    row.success ? 'true' : 'false',
    row.userId ?? '',
    row.username ?? '',
    row.isMasterLogin ? 'true' : 'false',
    row.createdAt.toISOString(),
  ].join('|');

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function computeSecurityAuditHash(row: {
  sequenceNo: number;
  previousHash: string;
  id: string;
  eventType: string;
  targetUserId?: string | null;
  actorIdentifier: string;
  platform: string;
  createdAt: Date;
}): string {
  const canonical = [
    String(row.sequenceNo),
    row.previousHash,
    row.id,
    row.eventType,
    row.targetUserId ?? '',
    row.actorIdentifier,
    row.platform,
    row.createdAt.toISOString(),
  ].join('|');

  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export const DEFAULT_AUDIT_RETENTION_YEARS = 7;
export const MIN_AUDIT_ARCHIVE_DAYS = 90;

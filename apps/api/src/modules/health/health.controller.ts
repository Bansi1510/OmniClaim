import { Controller, Get, HttpCode, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { StorageService } from '../storage/storage.service';
import { AiJobStatus } from '@omniclaim/database';

@ApiTags('Health & Observability')
@Controller('api/v1/health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
  ) {}

  @Get('live')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Liveness probe for container orchestrators' })
  live() {
    return {
      status: 'UP',
      service: 'omniclaim-api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe checking PostgreSQL, Redis, Storage, AI Queue, and AI Service' })
  async ready() {
    const dbStart = Date.now();
    let dbOk = false;
    let dbError: string | undefined;
    try {
      await this.prisma.$queryRawUnsafe('SELECT 1');
      dbOk = true;
    } catch (err) {
      dbError = (err as Error).message;
    }
    const dbLatencyMs = Date.now() - dbStart;

    const redisStatus = await this.redis.ping();

    let storageProvider: string = 'UNKNOWN';
    let storageOk = false;
    try {
      storageProvider = this.storage.getStorageProvider();
      storageOk = true;
    } catch {
      storageOk = false;
    }

    let queuedJobs = 0;
    let deadLetterJobs = 0;
    try {
      [queuedJobs, deadLetterJobs] = await Promise.all([
        this.prisma.aiProcessingJob.count({
          where: { status: { in: [AiJobStatus.QUEUED, AiJobStatus.PROCESSING, AiJobStatus.RETRYING] } },
        }),
        this.prisma.aiProcessingJob.count({ where: { status: AiJobStatus.DEAD_LETTER } }),
      ]);
    } catch {
      // Ignore if table not queried
    }

    const aiUrl = process.env.AI_SERVICE_URL;
    let aiStatus: 'UP' | 'UNREACHABLE' | 'UNCONFIGURED' = aiUrl ? 'UNREACHABLE' : 'UNCONFIGURED';
    if (aiUrl) {
      try {
        const res = await fetch(`${aiUrl.replace(/\/$/, '')}/health`, {
          signal: AbortSignal.timeout(2000),
        });
        if (res.ok) aiStatus = 'UP';
      } catch {
        aiStatus = 'UNREACHABLE';
      }
    }

    const healthy = dbOk && redisStatus.ok && storageOk;
    const payload = {
      status: healthy ? 'READY' : 'DEGRADED',
      timestamp: new Date().toISOString(),
      dependencies: {
        database: { ok: dbOk, latencyMs: dbLatencyMs, ...(dbError ? { error: dbError } : {}) },
        redis: redisStatus,
        storage: { ok: storageOk, provider: storageProvider },
        aiQueue: { pendingOrRetrying: queuedJobs, deadLetter: deadLetterJobs },
        aiService: { status: aiStatus },
      },
    };

    if (!healthy) {
      throw new ServiceUnavailableException(payload);
    }
    return payload;
  }
}

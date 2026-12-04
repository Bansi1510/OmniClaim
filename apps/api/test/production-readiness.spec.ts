import {
  BadRequestException,
  ConflictException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AiJobStatus, ClaimStatus, MaterialType, Prisma } from '@omniclaim/database';
import { RedisService } from '../src/modules/redis/redis.service';
import { ClaimsService } from '../src/modules/claims/claims.service';
import { StorageService } from '../src/modules/storage/storage.service';
import { AiJobsService } from '../src/modules/ai-jobs/ai-jobs.service';
import { WebhookController } from '../src/modules/webhooks/webhook.controller';
import { ActuarialService } from '../src/modules/actuarial/actuarial.service';
import { HealthController } from '../src/modules/health/health.controller';
import { RateLimitGuard } from '../src/common/guards/rate-limit.guard';
import * as crypto from 'crypto';

describe('Production Readiness — Redis, Locks, Storage, AI Jobs, Policy Versioning, Health & Rate Limits', () => {
  describe('Redis Production Fail-Closed & Atomic Claim Locks', () => {
    it('fails closed in production mode when Redis is disconnected', async () => {
      const mockConfig: any = {
        get: jest.fn((key: string, def?: any) => {
          if (key === 'NODE_ENV') return 'production';
          if (key === 'REDIS_REQUIRED') return 'true';
          return def;
        }),
      };
      const redis = new RedisService(mockConfig);
      expect(redis.isStrictProductionMode()).toBe(true);
      await expect(redis.get('any-key')).rejects.toThrow(ServiceUnavailableException);
      await expect(redis.acquireDistributedLock('lock:1', 'user-1', 60)).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('rejects second adjuster with 409 Conflict when an unexpired claim lock exists', async () => {
      const future = new Date(Date.now() + 60_000);
      const mockConfig: any = {
        get: jest.fn((k: string, d?: any) => (k === 'NODE_ENV' ? 'test' : d)),
      };
      const redis = new RedisService(mockConfig);
      const mockTx: any = {
        claimLock: {
          findUnique: jest.fn().mockResolvedValue({
            claimId: 'clm-1',
            userId: 'adjuster-1',
            expiresAt: future,
            user: { fullName: 'Adjuster One', email: 'a1@omniclaim.internal' },
          }),
          upsert: jest.fn(),
        },
      };
      const mockPrisma: any = {
        $transaction: jest.fn((cb) => cb(mockTx)),
      };

      const claimsService = new ClaimsService(mockPrisma, {} as any, undefined, redis);
      // Adjuster 1 acquires lock in Redis first
      await expect(claimsService.acquireLock('clm-1', 'adjuster-2')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('Evidence Storage Security & Magic-Byte Validation', () => {
    const origNodeEnv = process.env.NODE_ENV;
    const origProvider = process.env.STORAGE_PROVIDER;

    afterEach(() => {
      process.env.NODE_ENV = origNodeEnv;
      process.env.STORAGE_PROVIDER = origProvider;
    });

    it('rejects spoofed non-image bytes masquerading as an upload', () => {
      const storage = new StorageService();
      const spoofed = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
      expect(() => storage.validateMagicBytes(spoofed, false)).toThrow(BadRequestException);
    });

    it('quarantines EICAR test signatures and accepts valid JPEG magic bytes', async () => {
      const storage = new StorageService();
      const eicar = Buffer.from('EICAR-STANDARD-ANTIVIRUS-TEST-FILE-PAYLOAD', 'utf8');
      await expect(storage.scanBuffer(eicar)).resolves.toBe('QUARANTINED');

      const validJpeg = Buffer.concat([
        Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        Buffer.alloc(32, 0x11),
      ]);
      expect(storage.validateMagicBytes(validJpeg, false)).toEqual({
        mimeType: 'image/jpeg',
        ext: 'jpg',
      });
    });

    it('prohibits local disk fallback in production unless STORAGE_PROVIDER=S3', () => {
      process.env.NODE_ENV = 'production';
      process.env.STORAGE_PROVIDER = 'LOCAL';
      delete process.env.STORAGE_ALLOW_LOCAL_IN_PROD;
      const storage = new StorageService();
      expect(() => storage.getStorageProvider()).toThrow(ServiceUnavailableException);
    });
  });

  describe('Persistent AI Jobs, Retries & Idempotent Webhooks', () => {
    it('transitions exhausted AI jobs to DEAD_LETTER and routes claim to AI_ANALYSIS_FAILED fallback', async () => {
      const mockPrisma: any = {
        aiProcessingJob: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'job-1',
            claimId: 'clm-1',
            attemptCount: 3,
            maxAttempts: 3,
          }),
          update: jest.fn().mockResolvedValue({
            id: 'job-1',
            status: AiJobStatus.DEAD_LETTER,
          }),
        },
        claim: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'clm-1',
            status: ClaimStatus.AI_PROCESSING,
            version: 2,
          }),
        },
        user: {
          findFirst: jest.fn().mockResolvedValue({ id: 'u-admin' }),
        },
      };
      const mockFsm: any = {
        isTransitionAllowed: jest.fn().mockReturnValue(true),
        executeTransition: jest.fn().mockResolvedValue({ newStatus: ClaimStatus.AI_ANALYSIS_FAILED }),
      };

      const aiJobs = new AiJobsService(mockPrisma, mockFsm);
      const res = await aiJobs.recordJobFailure('job-1', 'Timeout connecting to FastAPI');

      expect(res?.status).toBe(AiJobStatus.DEAD_LETTER);
      expect(mockFsm.executeTransition).toHaveBeenCalledWith(
        expect.objectContaining({
          claimId: 'clm-1',
          targetStatus: ClaimStatus.AI_ANALYSIS_FAILED,
        }),
      );
    });

    it('ignores duplicate webhook callbacks when AiProcessingJob is already COMPLETED', async () => {
      const mockPrisma: any = {
        claim: { findUnique: jest.fn().mockResolvedValue({ id: 'clm-1' }) },
        aiProcessingJob: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'job-1',
            claimId: 'clm-1',
            status: AiJobStatus.COMPLETED,
          }),
        },
        $transaction: jest.fn(),
      };
      const controller = new WebhookController(
        mockPrisma,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );

      const payload = { claimId: 'clm-1', jobId: 'job-1', damages: [] };
      const secret = process.env.AI_WEBHOOK_SECRET || process.env.HMAC_SECRET || 'omniclaim_production_hmac_secret_key_2026';
      const canonical = JSON.stringify(payload, Object.keys(payload).sort());
      const sig = crypto.createHmac('sha256', secret).update(canonical).digest('hex');

      const res = await controller.handleAiCompletion(payload, sig);
      expect(res.idempotentReplay).toBe(true);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('Policy Versioning Evaluation in Actuarial Engine', () => {
    it('evaluates claim payout against historical PolicyVersion terms instead of overwritten Policy terms', async () => {
      const mockTx: any = {
        claim: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            id: 'clm-1',
            policy: {
              vehicleYear: 2024,
              baseDeductible: new Prisma.Decimal('2000.00'), // Newer endorsed deductible
              coverageLimit: new Prisma.Decimal('10000.00'),
            },
            policyVersion: {
              versionNumber: 1,
              baseDeductible: new Prisma.Decimal('500.00'), // Historical deductible at incident time!
              coverageLimit: new Prisma.Decimal('50000.00'),
            },
            reconciliation: {
              items: [
                {
                  isVerifiedByDamage: true,
                  approvedCost: new Prisma.Decimal('1500.00'),
                  billLineItem: { isLabor: false, materialType: MaterialType.GLASS },
                },
              ],
            },
          }),
        },
        depreciationRule: { findMany: jest.fn().mockResolvedValue([]) },
        systemSetting: { findUnique: jest.fn().mockResolvedValue({ value: '750.00' }) },
        actuarialAssessment: {
          upsert: jest.fn(({ create }) => Promise.resolve(create)),
        },
      };

      const actuarial = new ActuarialService({ $transaction: jest.fn((cb) => cb(mockTx)) } as any);
      const res = await actuarial.computeNetPayout('clm-1');
      // 1500 - 0 glass dep - 500 historical deductible = 1000 (NOT 0 from 2000 endorsed deductible!)
      expect(Number(res.netPayout)).toBe(1000);
      expect(Number(res.applicableDeductible)).toBe(500);
    });
  });

  describe('Health Probes & Rate Limiting', () => {
    it('enforces rate-limit ceiling with HTTP 429 Too Many Requests', async () => {
      const mockConfig: any = {
        get: jest.fn((k: string, d?: any) => (k === 'NODE_ENV' ? 'test' : d)),
      };
      const redis = new RedisService(mockConfig);
      const reflector: any = {
        getAllAndOverride: jest.fn().mockReturnValue({ limit: 2, windowSeconds: 60, keyPrefix: 'test' }),
      };
      const guard = new RateLimitGuard(reflector, redis);
      const ctx: any = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ ip: '10.0.0.99', method: 'POST', path: '/login', headers: {} }),
          getResponse: () => ({ setHeader: jest.fn() }),
        }),
      };

      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      await expect(guard.canActivate(ctx)).rejects.toThrow(HttpException);
    });

    it('returns liveness and readiness dependency telemetry', async () => {
      const mockPrisma: any = {
        $queryRawUnsafe: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
        aiProcessingJob: { count: jest.fn().mockResolvedValue(0) },
      };
      const mockRedis: any = {
        ping: jest.fn().mockResolvedValue({ ok: true, latencyMs: 1, mode: 'MEMORY_DEV' }),
      };
      const mockStorage: any = { getStorageProvider: jest.fn().mockReturnValue('LOCAL') };

      const health = new HealthController(mockPrisma, mockRedis, mockStorage);
      expect(health.live().status).toBe('UP');
      const ready = await health.ready();
      expect(ready.status).toBe('READY');
      expect(ready.dependencies.database.ok).toBe(true);
    });
  });
});

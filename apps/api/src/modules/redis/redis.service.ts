import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isConnected = false;
  private warnedOffline = false;
  private readonly memoryCache = new Map<string, { value: string; expiresAt?: number }>();

  constructor(private readonly configService: ConfigService) {}

  isStrictProductionMode(): boolean {
    const nodeEnv = this.configService.get<string>('NODE_ENV', process.env.NODE_ENV || 'development');
    const redisRequired = this.configService.get<string>(
      'REDIS_REQUIRED',
      process.env.REDIS_REQUIRED || 'false',
    );
    return nodeEnv === 'production' || redisRequired.toLowerCase() === 'true';
  }

  async onModuleInit() {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    const redisHost = this.configService.get<string>('REDIS_HOST', 'localhost');
    const redisPort = Number(this.configService.get<number>('REDIS_PORT', 6379));
    const strictMode = this.isStrictProductionMode();

    const baseOpts = {
      connectTimeout: 2000,
      commandTimeout: 2000,
      maxRetriesPerRequest: strictMode ? 3 : 1,
      enableOfflineQueue: false,
      retryStrategy: (times: number) => {
        if (!strictMode && times > 3) {
          // Dev-only fallback: stop aggressive reconnect spam locally
          return null;
        }
        // In production/strict mode, never give up reconnecting
        return Math.min(times * 250, 5000);
      },
    };

    this.client = redisUrl
      ? new Redis(redisUrl, baseOpts)
      : new Redis({ host: redisHost, port: redisPort, ...baseOpts });

    this.client.on('ready', () => {
      this.isConnected = true;
      this.warnedOffline = false;
      this.logger.log(`Connected to Redis (${redisUrl ? 'REDIS_URL' : `${redisHost}:${redisPort}`})`);
    });

    this.client.on('close', () => {
      this.isConnected = false;
    });

    this.client.on('error', (err) => {
      this.isConnected = false;
      if (!this.warnedOffline) {
        this.warnedOffline = true;
        if (strictMode) {
          this.logger.error(`Redis connection error in strict production mode: ${err.message}`);
        } else {
          this.logger.warn(
            `Redis unavailable at ${redisHost}:${redisPort} (${err.message}). Using explicit dev in-memory fallback.`,
          );
        }
      }
    });

    if (strictMode) {
      try {
        await this.client.ping();
        this.isConnected = true;
      } catch (err) {
        throw new Error(
          `FATAL: Redis is required when NODE_ENV=production or REDIS_REQUIRED=true, but ping failed: ${(err as Error).message}`,
        );
      }
    }
  }

  private assertAvailableOrDevFallback(): boolean {
    if (this.client && this.isConnected) {
      return true;
    }
    if (this.isStrictProductionMode()) {
      throw new ServiceUnavailableException(
        'Redis coordination service is unavailable in production mode.',
      );
    }
    return false;
  }

  getClient(): Redis | null {
    return this.client;
  }

  async ping(): Promise<{
    ok: boolean;
    latencyMs: number;
    mode: 'REDIS' | 'MEMORY_DEV' | 'UNAVAILABLE';
  }> {
    const start = Date.now();
    if (this.client) {
      try {
        const res = await this.client.ping();
        if (res === 'PONG') {
          this.isConnected = true;
          return { ok: true, latencyMs: Date.now() - start, mode: 'REDIS' };
        }
      } catch {
        this.isConnected = false;
      }
    }
    if (!this.isStrictProductionMode()) {
      return { ok: true, latencyMs: Date.now() - start, mode: 'MEMORY_DEV' };
    }
    return { ok: false, latencyMs: Date.now() - start, mode: 'UNAVAILABLE' };
  }

  async get(key: string): Promise<string | null> {
    if (this.assertAvailableOrDevFallback()) {
      try {
        return await this.client!.get(key);
      } catch (err) {
        if (this.isStrictProductionMode()) {
          throw new ServiceUnavailableException(`Redis GET failed: ${(err as Error).message}`);
        }
      }
    }
    const entry = this.memoryCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt < Date.now()) {
      this.memoryCache.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.assertAvailableOrDevFallback()) {
      try {
        if (ttlSeconds) {
          await this.client!.set(key, value, 'EX', ttlSeconds);
        } else {
          await this.client!.set(key, value);
        }
        return;
      } catch (err) {
        if (this.isStrictProductionMode()) {
          throw new ServiceUnavailableException(`Redis SET failed: ${(err as Error).message}`);
        }
      }
    }
    this.memoryCache.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
  }

  async del(key: string): Promise<void> {
    this.memoryCache.delete(key);
    if (this.assertAvailableOrDevFallback()) {
      try {
        await this.client!.del(key);
      } catch (err) {
        if (this.isStrictProductionMode()) {
          throw new ServiceUnavailableException(`Redis DEL failed: ${(err as Error).message}`);
        }
      }
    }
  }

  /**
   * Non-blocking cursor-based SCAN + UNLINK (never uses blocking KEYS).
   */
  async deletePattern(pattern: string): Promise<void> {
    const prefix = pattern.replace(/\*$/, '');
    for (const k of Array.from(this.memoryCache.keys())) {
      if (k.startsWith(prefix)) this.memoryCache.delete(k);
    }

    if (this.assertAvailableOrDevFallback()) {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await this.client!.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
        cursor = nextCursor;
        if (keys.length > 0) {
          if (typeof (this.client as any).unlink === 'function') {
            await (this.client as any).unlink(...keys);
          } else {
            await this.client!.del(...keys);
          }
        }
      } while (cursor !== '0');
    }
  }

  /**
   * Atomic distributed lock using Redis SET NX EX.
   * Returns true if acquired (or renewed by same owner), false if held by another owner.
   */
  async acquireDistributedLock(
    key: string,
    ownerId: string,
    ttlSeconds = 60,
  ): Promise<{ acquired: boolean; currentOwner?: string }> {
    if (this.assertAvailableOrDevFallback()) {
      const lua = `
        local cur = redis.call("GET", KEYS[1])
        if (not cur) or (cur == ARGV[1]) then
          redis.call("SET", KEYS[1], ARGV[1], "EX", tonumber(ARGV[2]))
          return "OK"
        end
        return cur
      `;
      const result = await this.client!.eval(lua, 1, key, ownerId, String(ttlSeconds));
      if (result === 'OK') {
        return { acquired: true, currentOwner: ownerId };
      }
      return { acquired: false, currentOwner: String(result) };
    }

    // Explicit dev-only local fallback
    const existing = this.memoryCache.get(key);
    if (existing && (!existing.expiresAt || existing.expiresAt > Date.now()) && existing.value !== ownerId) {
      return { acquired: false, currentOwner: existing.value };
    }
    this.memoryCache.set(key, {
      value: ownerId,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    return { acquired: true, currentOwner: ownerId };
  }

  /**
   * Releases a distributed lock only if owned by `ownerId`.
   */
  async releaseDistributedLock(key: string, ownerId: string): Promise<boolean> {
    if (this.assertAvailableOrDevFallback()) {
      const lua = `
        if redis.call("GET", KEYS[1]) == ARGV[1] then
          return redis.call("DEL", KEYS[1])
        end
        return 0
      `;
      const res = await this.client!.eval(lua, 1, key, ownerId);
      return Number(res) > 0;
    }

    const existing = this.memoryCache.get(key);
    if (existing?.value === ownerId) {
      this.memoryCache.delete(key);
      return true;
    }
    return false;
  }

  /**
   * Fixed-window atomic rate-limit counter.
   */
  async incrementRateLimit(
    key: string,
    windowSeconds: number,
  ): Promise<{ count: number; ttlSeconds: number }> {
    if (this.client && this.isConnected) {
      try {
        const lua = `
          local c = redis.call("INCR", KEYS[1])
          if c == 1 then
            redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
          end
          local ttl = redis.call("TTL", KEYS[1])
          return {c, ttl}
        `;
        const res = (await this.client.eval(lua, 1, key, String(windowSeconds))) as [number, number];
        return { count: Number(res[0]), ttlSeconds: Math.max(1, Number(res[1])) };
      } catch (err) {
        if (this.isStrictProductionMode()) {
          throw new ServiceUnavailableException(`Redis rate-limit error: ${(err as Error).message}`);
        }
      }
    } else if (this.isStrictProductionMode()) {
      throw new ServiceUnavailableException('Redis rate-limiting unavailable in production mode.');
    }

    const now = Date.now();
    const existing = this.memoryCache.get(key);
    if (!existing || (existing.expiresAt && existing.expiresAt <= now)) {
      this.memoryCache.set(key, {
        value: '1',
        expiresAt: now + windowSeconds * 1000,
      });
      return { count: 1, ttlSeconds: windowSeconds };
    }
    const next = Number(existing.value || '0') + 1;
    this.memoryCache.set(key, { value: String(next), expiresAt: existing.expiresAt });
    return {
      count: next,
      ttlSeconds: existing.expiresAt ? Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)) : windowSeconds,
    };
  }

  onModuleDestroy() {
    if (this.client) {
      this.client.disconnect();
    }
  }
}

import { SetMetadata, Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RedisService } from '../../modules/redis/redis.service';

export const RATE_LIMIT_KEY = 'omniclaim:rate_limit';

export interface RateLimitConfig {
  limit: number;
  windowSeconds: number;
  keyPrefix?: string;
}

export const RateLimit = (limit: number, windowSeconds: number, keyPrefix?: string) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, windowSeconds, keyPrefix } as RateLimitConfig);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.reflector.getAllAndOverride<RateLimitConfig | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!config) return true;

    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const ip =
      req.ip ||
      (typeof req.headers?.['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '127.0.0.1');
    const routeId = config.keyPrefix || `${req.method}:${req.route?.path || req.path || 'global'}`;
    const key = `ratelimit:${routeId}:${ip}`;

    const { count, ttlSeconds } = await this.redis.incrementRateLimit(key, config.windowSeconds);
    if (typeof res?.setHeader === 'function') {
      res.setHeader('X-RateLimit-Limit', String(config.limit));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, config.limit - count)));
    }

    if (count > config.limit) {
      if (typeof res?.setHeader === 'function') {
        res.setHeader('Retry-After', String(ttlSeconds));
      }
      throw new HttpException(
        `Too many requests. Please retry after ${ttlSeconds} second(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}

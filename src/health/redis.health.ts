import { Injectable, Logger } from '@nestjs/common';
import {
  HealthIndicatorService,
  type HealthIndicatorResult,
} from '@nestjs/terminus';
import { Redis } from 'ioredis';
import { failureReasonOf } from '../common/errors';

/** Redis answers PING within 2 s. */
@Injectable()
export class RedisHealthIndicator {
  private readonly logger = new Logger(RedisHealthIndicator.name);

  constructor(
    private readonly indicators: HealthIndicatorService,
    private readonly redis: Redis,
  ) {}

  isHealthy(key: string): Promise<HealthIndicatorResult> {
    return this.indicators
      .check(key)
      .attempt(async () => {
        await this.redis.ping();
      })
      .withTimeout('2s')
      .withFailureData((error) => {
        this.logger.warn('Redis failed the readiness check', {
          reason: failureReasonOf(error),
        });
        // In place of the client's message, which can name the host.
        return { message: 'Redis did not answer' };
      });
  }
}

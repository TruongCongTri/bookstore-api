import {
  Global,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { failureReasonOf } from '../../common/errors';
import type { Env } from '../../config/env';

const logger = new Logger('Redis');

function createClient(url: string): Redis {
  const redis = new Redis(url, {
    // Connects on the first command, so the tests that use no Redis need none.
    lazyConnect: true,
    connectTimeout: 2_000,
    // While Redis is unreachable, a command waits for one reconnection, then fails.
    maxRetriesPerRequest: 1,
  });
  // ioredis reports each failed reconnection: log only the changes.
  let reachable = true;
  redis.on('error', (error: unknown) => {
    if (reachable) {
      reachable = false;
      logger.error('Redis is unreachable', {
        reason: failureReasonOf(error),
      });
    }
  });
  redis.on('ready', () => {
    if (!reachable) {
      reachable = true;
      logger.log('Redis is reachable again');
    }
  });
  return redis;
}

/** The app's Redis (Valkey) client, injected by its class: `constructor(private readonly redis: Redis)`. */
@Global()
@Module({
  providers: [
    {
      provide: Redis,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        createClient(config.get('REDIS_URL', { infer: true })),
    },
  ],
  exports: [Redis],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(private readonly redis: Redis) {}

  /** Like the database pool, closed after the server: the requests in flight may still need it. */
  async onApplicationShutdown(): Promise<void> {
    if (this.redis.status === 'ready') {
      // Waits for the replies to the commands already sent.
      await this.redis.quit();
    } else {
      this.redis.disconnect();
    }
  }
}

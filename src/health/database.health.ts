import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  HealthIndicatorService,
  type HealthIndicatorResult,
} from '@nestjs/terminus';
import { sql } from 'drizzle-orm';
import { failureReasonOf } from '../common/errors';
import type { Database } from '../infra/database/database';

/** Postgres answers a query, through the app's pool, within 2 s. */
@Injectable()
export class DatabaseHealthIndicator {
  private readonly logger = new Logger(DatabaseHealthIndicator.name);

  constructor(
    private readonly indicators: HealthIndicatorService,
    @InjectDrizzle() private readonly db: Database,
  ) {}

  isHealthy(key: string): Promise<HealthIndicatorResult> {
    return this.indicators
      .check(key)
      .attempt(async () => {
        await this.db.execute(sql`select 1`);
      })
      .withTimeout('2s')
      .withFailureData((error) => {
        this.logger.warn('Postgres failed the readiness check', {
          reason: failureReasonOf(error),
        });
        // In place of the driver's message, which names the host.
        return { message: 'Postgres did not answer' };
      });
  }
}

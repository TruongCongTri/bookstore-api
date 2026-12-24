import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { PgTransactionConfig } from 'drizzle-orm/pg-core';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Database, Transaction } from './database';
import { databaseErrorOf } from './errors';

/** A deadlock's victim (40P01) and a serialization failure (40001): nothing was wrong with the work. */
const RERUN_ON = new Set(['40P01', '40001']);

/** Runs after the first: 4 in all. */
const MAX_RERUNS = 3;

@Injectable()
export class Transactions {
  private readonly logger = new Logger(Transactions.name);

  constructor(@InjectDrizzle() private readonly db: Database) {}

  /**
   * Runs `work` in one transaction, and commits it. When Postgres stops the transaction on a deadlock or
   * a serialization failure, it has rolled it back: `work` runs again from the start, after a short
   * random pause, at most 3 more times. Any other error surfaces at once.
   *
   * Since `work` can run more than once, everything it does goes through `tx`: no network call, no
   * change outside the transaction. Nor a `run()` of its own: that takes a second connection and commits
   * on its own, even when this transaction rolls back. Pass `tx` instead.
   */
  async run<T>(
    work: (tx: Transaction) => Promise<T>,
    config?: PgTransactionConfig,
  ): Promise<T> {
    for (let rerun = 1; ; rerun += 1) {
      try {
        return await this.db.transaction(work, config);
      } catch (error) {
        const sqlState = databaseErrorOf(error)?.code;
        if (
          rerun > MAX_RERUNS ||
          sqlState === undefined ||
          !RERUN_ON.has(sqlState)
        ) {
          throw error;
        }
        this.logger.warn('Running the transaction again', { sqlState, rerun });
        // Random, so that the transactions that collided don't collide again: up to 50, 100, then 200 ms.
        await sleep(Math.random() * 25 * 2 ** rerun);
      }
    }
  }
}

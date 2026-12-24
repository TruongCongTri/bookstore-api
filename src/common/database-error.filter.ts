import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  Logger,
} from '@nestjs/common';
import { DrizzleQueryError } from 'drizzle-orm';
import type { Response } from 'express';
import { DatabaseError } from 'pg';
import { databaseErrorOf } from '../infra/database/errors';
import { errorCodeOf } from './errors';

/** A unique violation (23505) and a check violation (23514). */
const CONFLICTS = new Set(['23505', '23514']);

/**
 * Answers a request whose query failed. A unique or check violation answers 409: the database enforces
 * those rules, and use cases don't check them first. Anything else answers 500.
 *
 * The log line names the SQLSTATE, the constraint and the query, never its parameters or Postgres's
 * message, which can quote them. Neither reaches the client.
 */
@Catch(DrizzleQueryError, DatabaseError)
export class DatabaseErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseErrorFilter.name);

  catch(error: DrizzleQueryError | DatabaseError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const cause = databaseErrorOf(error);
    if (cause?.code !== undefined && CONFLICTS.has(cause.code)) {
      this.logger.warn('A write conflicts with a constraint', {
        sqlState: cause.code,
        table: cause.table,
        constraint: cause.constraint,
      });
      response.status(409).type('application/problem+json').json({
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        code: 'conflict',
      });
      return;
    }
    this.logger.error('A query failed', {
      code: errorCodeOf(error),
      query: error instanceof DrizzleQueryError ? error.query : undefined,
    });
    response
      .status(500)
      .json({ statusCode: 500, message: 'Internal server error' });
  }
}

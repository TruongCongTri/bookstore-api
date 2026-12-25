import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { TracerService } from '@nestjs/observe';
import { DrizzleQueryError } from 'drizzle-orm';
import type { Response } from 'express';
import { STATUS_CODES } from 'node:http';
import { DatabaseError } from 'pg';
import { databaseErrorOf } from '../infra/database/errors';
import { errorCodeOf } from './errors';
import type { ProblemDto } from './problem.dto';
import { ValidationFailedException } from './validation';

/** A unique violation (23505) and a check violation (23514). */
const CONFLICTS = new Set(['23505', '23514']);

/** A problem with no detail: what a 5xx answers, whatever went wrong. */
function problem(status: number, code?: string): ProblemDto {
  // The enum's name for the status, such as NOT_FOUND.
  const name: string | undefined = HttpStatus[status];
  return {
    type: 'about:blank',
    title: STATUS_CODES[status] ?? 'Error',
    status,
    code: code ?? name?.toLowerCase() ?? 'error',
  };
}

/** The message an HttpException was given, unless it only repeats the status's phrase. */
function detailOf(exception: HttpException, title: string): string | undefined {
  const response = exception.getResponse();
  const message =
    typeof response === 'string'
      ? response
      : typeof response === 'object' &&
          'message' in response &&
          typeof response.message === 'string'
        ? response.message
        : undefined;
  return message === title ? undefined : message;
}

/** An error's stack, read by shape: an error from Node's own modules can come from another realm. */
function stackOf(error: unknown): string {
  return typeof error === 'object' &&
    error !== null &&
    'stack' in error &&
    typeof error.stack === 'string'
    ? error.stack
    : String(error);
}

/**
 * Answers every error as an RFC 9457 problem document (`application/problem+json`) carrying the request's id:
 * - an `HttpException`, with its status, its `errorCode` as the code (or else the status's name in snake case), its
 *   message as the detail below 500, and a validation failure's fields;
 * - a failed query: a unique or check violation is a 409 `conflict` (the database enforces those rules, and use cases
 *   don't check them first); any other, a 500;
 * - anything else, a 500.
 * A 500 says nothing more: the error goes to the log, with its stack. A failed query's line names its SQLSTATE, its
 * constraint and its query, never its parameters or Postgres's message, which can quote them.
 */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  constructor(private readonly tracer: TracerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { type, title, status, detail, code, errors } =
      this.problemOf(exception);
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) {
      // An answer that failed partway: too late for a problem, and the error is logged.
      response.end();
      return;
    }
    response
      .status(status)
      .type('application/problem+json')
      .json({
        type,
        title,
        status,
        detail,
        code,
        requestId: this.tracer.currentTraceId() ?? undefined,
        errors,
      });
  }

  private problemOf(exception: unknown): ProblemDto {
    if (exception instanceof HttpException) {
      return this.httpProblemOf(exception);
    }
    if (
      exception instanceof DrizzleQueryError ||
      exception instanceof DatabaseError
    ) {
      return this.databaseProblemOf(exception);
    }
    this.logger.error('A request failed', stackOf(exception));
    return problem(HttpStatus.INTERNAL_SERVER_ERROR);
  }

  private httpProblemOf(exception: HttpException): ProblemDto {
    const status = exception.getStatus();
    const answer = problem(status, exception.errorCode);
    if (status >= 500) {
      this.logger.error('A request failed', stackOf(exception));
      return answer;
    }
    answer.detail = detailOf(exception, answer.title);
    if (exception instanceof ValidationFailedException) {
      answer.errors = exception.errors;
    }
    return answer;
  }

  private databaseProblemOf(
    error: DrizzleQueryError | DatabaseError,
  ): ProblemDto {
    const cause = databaseErrorOf(error);
    if (cause?.code !== undefined && CONFLICTS.has(cause.code)) {
      this.logger.warn('A write conflicts with a constraint', {
        sqlState: cause.code,
        table: cause.table,
        constraint: cause.constraint,
      });
      return problem(HttpStatus.CONFLICT, 'conflict');
    }
    this.logger.error('A query failed', {
      code: errorCodeOf(error),
      query: error instanceof DrizzleQueryError ? error.query : undefined,
    });
    return problem(HttpStatus.INTERNAL_SERVER_ERROR);
  }
}

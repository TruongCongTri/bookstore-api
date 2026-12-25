import { Catch, Controller, Get, UseFilters } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  type HealthCheckResult,
} from '@nestjs/terminus';
import { DatabaseHealthIndicator } from './database.health';
import { RedisHealthIndicator } from './redis.health';

/**
 * Nest's own answers to errors. A subclass, as its constructor takes no argument: Nest would warn at every start that
 * nothing says what to pass to BaseExceptionFilter's. It gets the HTTP adapter through a property instead.
 */
@Catch()
class NestAnswersFilter extends BaseExceptionFilter {}

/**
 * The platform's probes, outside /v1 and the OpenAPI document. Their errors keep Nest's own answers, not problem
 * documents: a failing check's 503 carries terminus's report of each dependency.
 */
@ApiExcludeController()
@UseFilters(NestAnswersFilter)
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseHealthIndicator,
    private readonly redis: RedisHealthIndicator,
  ) {}

  /** The process is up. It checks no dependency: restarting the API wouldn't fix one. */
  @Get('live')
  @HealthCheck()
  live(): Promise<HealthCheckResult> {
    return this.health.check([]);
  }

  /**
   * The API can serve requests: Postgres and Redis answer. After SIGTERM it answers 503 for the grace
   * period (SHUTDOWN_GRACE_MS), so the load balancer stops sending requests before the server closes.
   */
  @Get('ready')
  @HealthCheck()
  ready(): Promise<HealthCheckResult> {
    return this.health.check([
      () => this.database.isHealthy('database'),
      () => this.redis.isHealthy('redis'),
    ]);
  }
}

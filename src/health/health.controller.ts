import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  type HealthCheckResult,
} from '@nestjs/terminus';

/** The platform's probes, outside /v1. */
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthCheckService) {}

  /** The process is up. It checks no dependency: restarting the API wouldn't fix one. */
  @Get('live')
  @HealthCheck()
  live(): Promise<HealthCheckResult> {
    return this.health.check([]);
  }
}

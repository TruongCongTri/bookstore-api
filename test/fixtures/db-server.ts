// Run by test/shutdown-db.int-spec.ts in a child process: the app as main.ts sets it up, plus a slow route
// that queries Postgres and a quick one.
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql } from 'drizzle-orm';
import { setTimeout as sleep } from 'node:timers/promises';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import type { Database } from '../../src/infra/database/database';

@Controller()
class FixtureController {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Queries Postgres 2 s in: after a 1 s grace period, the server is closing by then. */
  @Get('slow-query')
  async slowQuery(): Promise<{ queried: true }> {
    process.send?.('request-started');
    await sleep(2_000);
    await this.db.execute(sql`select 1`);
    return { queried: true };
  }

  @Get('quick')
  quick(): { quick: true } {
    return { quick: true };
  }
}

@Module({ imports: [AppModule], controllers: [FixtureController] })
class DbServerModule {}

// Windows can't deliver SIGTERM to a child process (it kills it instead), so the test asks over IPC, and
// the process's SIGTERM listeners run as they would for a real one.
process.on('message', (message) => {
  if (message === 'SIGTERM') {
    process.emit('SIGTERM', 'SIGTERM');
  }
});

async function start(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(DbServerModule);
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  process.send?.({ url: await app.getUrl() });
}

start().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

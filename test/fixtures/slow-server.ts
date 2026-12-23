// Run by test/shutdown.e2e-spec.ts in a child process: the app as main.ts sets it up, plus one slow route.
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { setTimeout as sleep } from 'node:timers/promises';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';

@Controller('slow')
class SlowController {
  @Get()
  async answer(): Promise<{ finished: true }> {
    process.send?.('request-started');
    await sleep(1_500);
    return { finished: true };
  }
}

@Module({ imports: [AppModule], controllers: [SlowController] })
class SlowServerModule {}

// Windows can't deliver SIGTERM to a child process (it kills it instead), so the test asks over IPC, and
// the process's SIGTERM listeners run as they would for a real one.
process.on('message', (message) => {
  if (message === 'SIGTERM') {
    process.emit('SIGTERM', 'SIGTERM');
  }
});

async function start(): Promise<void> {
  const app =
    await NestFactory.create<NestExpressApplication>(SlowServerModule);
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  process.send?.({ url: await app.getUrl() });
}

start().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

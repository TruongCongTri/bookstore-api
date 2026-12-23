import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp, createLogger } from './app.setup';
import type { Env } from './config/env';
import { ObserveInstrument } from './observe';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    // JSON from the first line. When a module fails to load (a bad environment, say), Nest logs the
    // error through this logger and exits with code 1.
    logger: createLogger(),
  });
  configureApp(app);
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  await app.listen(config.get('PORT', { infer: true }));
}

// What fails once the modules have loaded, such as a port already taken.
bootstrap().catch((error: unknown) => {
  createLogger().fatal(
    'The API failed to start',
    error instanceof Error ? error.stack : String(error),
    'Bootstrap',
  );
  process.exit(1);
});

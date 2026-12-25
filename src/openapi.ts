import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { configureApp, createLogger } from './app.setup';
import { openApiDocument } from './common/openapi';

/** Beside package.json: dist/openapi.js runs this file once built. */
const SPEC = join(__dirname, '..', 'openapi.json');

/**
 * `npm run openapi`: writes the OpenAPI document of the app as `nest build` made it, with the @nestjs/swagger plugin's
 * descriptions of the DTOs, to openapi.json. It reads the environment as the API does (.env locally), and connects to
 * nothing: the database and Redis connect on first use.
 */
async function writeSpec(): Promise<void> {
  const logger = createLogger();
  logger.setLogLevels(['warn', 'error', 'fatal']);
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger,
  });
  try {
    // As main.ts sets the app up, so the paths are those it serves.
    configureApp(app).useLogger(logger);
    await writeFile(SPEC, `${JSON.stringify(openApiDocument(app), null, 2)}\n`);
  } finally {
    await app.close();
  }
}

writeSpec().catch((error: unknown) => {
  createLogger().fatal(
    'Writing openapi.json failed',
    error instanceof Error ? error.stack : String(error),
    'OpenAPI',
  );
  process.exit(1);
});

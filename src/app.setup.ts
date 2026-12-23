import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * What `main.ts` sets up on the app, shared with the tests, which don't run `main.ts`.
 * Call it before `init()` or `listen()`.
 */
export function configureApp(
  app: NestExpressApplication,
): NestExpressApplication {
  return app;
}

import { ConsoleLogger, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TracerService } from '@nestjs/observe';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import { openApiDocument } from './common/openapi';
import { parseQuery } from './common/query';
import type { Env } from './config/env';

/**
 * Fields masked in log lines, matched by name at any depth and in any case: passwords, tokens,
 * personal data and the app's own secrets. A string message is printed as it is, so it never carries
 * one of these.
 */
export const REDACTED_LOG_FIELDS = [
  'authorization',
  'proxy-authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'password',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'refreshToken',
  'idToken',
  'secret',
  'clientSecret',
  'apiKey',
  // The app's own secrets: Observe's keys and the database and Redis URLs, under each name they go by.
  'appKey',
  'appSecret',
  'OBSERVE_APP_KEY',
  'OBSERVE_APP_SECRET',
  'DATABASE_URL',
  'connectionString',
  'REDIS_URL',
  'email',
  'phone',
  'address',
];

/** JSON lines on stdout (errors on stderr), for the platform to collect. */
export function createLogger(): ConsoleLogger {
  return new ConsoleLogger({ json: true, redact: REDACTED_LOG_FIELDS });
}

/**
 * What `main.ts` sets up on the app, shared with the tests, which don't run `main.ts`.
 * Call it before `init()` or `listen()`.
 */
export function configureApp(
  app: NestExpressApplication,
): NestExpressApplication {
  app.useLogger(createLogger());
  // Helmet's defaults, without X-Powered-By. No CORS: browsers call the web, never the API.
  app.useSecurityHeaders();
  // On SIGTERM, Nest runs onModuleDestroy and beforeApplicationShutdown, then closes the server, which
  // lets the requests in flight finish, then runs onApplicationShutdown. So what those requests still
  // need, a database pool say, closes in onApplicationShutdown.
  app.enableShutdownHooks();

  // The request id is Observe's trace id: the caller's X-Request-Id when it's a short token (letters,
  // digits and ._:-, 128 at most), a new UUIDv7 otherwise. Observe puts it on the request's log lines,
  // and the response carries it back, so a caller can find its request in our logs.
  const tracer = app.get(TracerService);
  app.use((_request: Request, response: Response, next: NextFunction) => {
    const requestId = tracer.currentTraceId();
    if (requestId) {
      response.setHeader('X-Request-Id', requestId);
    }
    next();
  });

  // A list's filter[name] parameters arrive as one `filter` object (see parseQuery).
  app.set('query parser', parseQuery);
  // Only the route groups name a version (src/common/route-groups.ts): their routes are under /v1, and the health
  // checks keep their paths.
  app.enableVersioning({ type: VersioningType.URI });
  // The OpenAPI document, browsable outside production, and built on its first request. After the security headers
  // and the request id, which the pages get too.
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  if (config.get('NODE_ENV', { infer: true }) !== 'production') {
    SwaggerModule.setup('docs', app, () => openApiDocument(app));
  }

  // Longer than the load balancer's idle timeout, or it now and then reuses a connection Node has
  // just closed, and answers 502.
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  // close() ends only the connections idle at that moment: a keep-alive connection whose request
  // finishes later would keep the process up for the whole keepAliveTimeout. So while the server
  // closes, each finished response ends the connections it leaves idle.
  server.on('request', (_request, response) => {
    response.once('finish', () => {
      if (!server.listening) {
        server.closeIdleConnections();
      }
    });
  });
  return app;
}

import { ConfigService } from '@nestjs/config';
import { OBSERVE_OPTIONS, type ObserveOptions } from '@nestjs/observe';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { createTestApp } from './create-test-app';

/** Whether Observe's `http.ignore` leaves this path out of its traces (as paths or regular expressions). */
function ignores(options: ObserveOptions, path: string): boolean {
  const ignore = options.http?.ignore;
  return (
    Array.isArray(ignore) &&
    ignore.some((entry) =>
      typeof entry === 'string'
        ? entry === path
        : entry instanceof RegExp && entry.test(path),
    )
  );
}

describe('The app as main.ts sets it up', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers GET /health/live with 200, outside /v1', async () => {
    const response = await request(app.getHttpServer())
      .get('/health/live')
      .expect(200);
    expect(response.body).toMatchObject({ status: 'ok' });
  });

  it('sends the security headers, and neither X-Powered-By nor a CORS header, to a cross-origin caller', async () => {
    const response = await request(app.getHttpServer())
      .get('/health/live')
      .set('Origin', 'https://elsewhere.example')
      .expect(200);
    expect(response.headers).toMatchObject({
      'content-security-policy': expect.stringContaining("default-src 'self'"),
      'strict-transport-security': expect.stringMatching(/^max-age=\d+/),
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'SAMEORIGIN',
      'cross-origin-resource-policy': 'same-origin',
    });
    expect(response.headers).not.toHaveProperty('x-powered-by');
    expect(response.headers).not.toHaveProperty('access-control-allow-origin');
  });

  it('allows no origin in a CORS preflight', async () => {
    const response = await request(app.getHttpServer())
      .options('/health/live')
      .set('Origin', 'https://elsewhere.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(response.headers).not.toHaveProperty('access-control-allow-origin');
  });

  it("keeps idle connections 65 s and waits 66 s for headers, longer than the load balancer's idle timeout", () => {
    const server = app.getHttpServer();
    expect(server.keepAliveTimeout).toBe(65_000);
    expect(server.headersTimeout).toBe(66_000);
  });

  it('keeps Observe off without its keys', () => {
    expect(app.get<ObserveOptions>(OBSERVE_OPTIONS).enabled).toBe(false);
  });
});

describe('Observe, once the project is linked', () => {
  it('turns on when both keys are set, and leaves the health checks out of its traces', async () => {
    // compile() alone: without init() the agent never starts, so nothing is sent.
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService({
          OBSERVE_APP_KEY: 'test-key',
          OBSERVE_APP_SECRET: 'test-secret',
        }),
      )
      .compile();
    try {
      const options = moduleRef.get<ObserveOptions>(OBSERVE_OPTIONS);
      expect(options.enabled).toBe(true);
      expect(ignores(options, '/health/live')).toBe(true);
    } finally {
      await moduleRef.close();
    }
  });
});

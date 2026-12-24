import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import type { StartedTestContainer } from 'testcontainers';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { validateEnv } from '../src/config/env';
import {
  adminUrlOf,
  redisUrlOf,
  startPostgres,
  startValkey,
  stopContainers,
} from './int/containers';

// Probes answer the internet: they never name a host, a port or a driver's error.
const INTERNALS = /ECONNREFUSED|localhost|127\.0\.0\.1|Failed query/;

describe('The readiness check', () => {
  // Containers of its own, since it stops them. The end stops any a test left running.
  const running = new Set<StartedTestContainer>();
  let postgres: StartedPostgreSqlContainer;
  let valkey: StartedTestContainer;
  let app: NestExpressApplication;

  beforeAll(async () => {
    postgres = await startPostgres();
    running.add(postgres);
    valkey = await startValkey();
    running.add(valkey);
    const env = validateEnv({
      ...process.env,
      DATABASE_URL: adminUrlOf(postgres),
      REDIS_URL: redisUrlOf(valkey),
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(env))
      .compile();
    app = configureApp(
      moduleRef.createNestApplication<NestExpressApplication>(),
    );
    await app.init();
  }, 120_000);

  afterAll(async () => {
    try {
      await app.close();
    } finally {
      await stopContainers([...running]);
    }
  });

  async function stop(container: StartedTestContainer): Promise<void> {
    running.delete(container);
    await container.stop();
  }

  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('answers 200 while Postgres and Redis answer', async () => {
    const response = await get('/health/ready');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' }, redis: { status: 'up' } },
    });
  });

  it('answers 503 once Postgres stops, while /health/live stays 200', async () => {
    await stop(postgres);
    const response = await get('/health/ready');
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      error: { database: { status: 'down' } },
      info: { redis: { status: 'up' } },
    });
    expect(JSON.stringify(response.body)).not.toMatch(INTERNALS);
    expect((await get('/health/live')).status).toBe(200);
  });

  it('names Redis too once it stops', async () => {
    await stop(valkey);
    const response = await get('/health/ready');
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      error: { database: { status: 'down' }, redis: { status: 'down' } },
    });
    expect(JSON.stringify(response.body)).not.toMatch(INTERNALS);
    expect((await get('/health/live')).status).toBe(200);
  });
});

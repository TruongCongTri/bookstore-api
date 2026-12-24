import { ConfigService } from '@nestjs/config';
import { getDrizzleToken } from '@nestjs/drizzle';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { once } from 'node:events';
import { connect, createServer, type Socket } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { validateEnv } from '../src/config/env';
import type { Database } from '../src/infra/database/database';
import { intEnv } from './int/support';

/**
 * A TCP proxy in front of Postgres that can fall silent, as a network that starts dropping packets does:
 * its connections stay open, but nothing sent on them arrives. After `resume()`, new connections get
 * through again; the ones it silenced never do.
 */
async function startProxy(target: URL) {
  const sockets = new Set<Socket>();
  const links: [Socket, Socket][] = [];
  let silent = false;
  const track = (socket: Socket): void => {
    sockets.add(socket);
    // close() resets the connections: that's how they end here.
    socket.on('error', () => socket.destroy());
    socket.on('close', () => sockets.delete(socket));
  };
  const server = createServer((client) => {
    track(client);
    if (silent) {
      return;
    }
    const upstream = connect(Number(target.port), target.hostname);
    track(upstream);
    client.pipe(upstream);
    upstream.pipe(client);
    links.push([client, upstream]);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('The proxy has no TCP port');
  }
  const url = new URL(target);
  url.port = String(address.port);
  return {
    url: url.toString(),
    fallSilent(): void {
      silent = true;
      for (const [client, upstream] of links) {
        client.unpipe(upstream);
        upstream.unpipe(client);
      }
    },
    resume(): void {
      silent = false;
    },
    async close(): Promise<void> {
      for (const socket of sockets) {
        socket.destroy();
      }
      server.close();
      await once(server, 'close');
    },
  };
}

describe('The database pool', () => {
  let proxy: Awaited<ReturnType<typeof startProxy>>;
  let app: NestExpressApplication;

  beforeAll(async () => {
    proxy = await startProxy(new URL(intEnv('DATABASE_URL')));
    const env = validateEnv({ ...process.env, DATABASE_URL: proxy.url });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(env))
      .compile();
    app = configureApp(
      moduleRef.createNestApplication<NestExpressApplication>(),
    );
    // On a port, so that the checks below can run side by side.
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    // The proxy first: the pool's close waits for every query still waiting on it.
    await proxy.close();
    await app.close();
  });

  const readiness = async (): Promise<number> =>
    (await request(app.getHttpServer()).get('/health/ready')).status;

  it('gives back the connection of a query Postgres never answers, so the readiness check recovers once Postgres answers again', async () => {
    const db = app.get<Database>(getDrizzleToken());
    const size = db.$client.options.max;
    // Every connection the pool holds, opened at once.
    await Promise.all(
      Array.from({ length: size }, () => db.execute(sql`select 1`)),
    );
    proxy.fallSilent();
    // Each check gives up after 2 s, and leaves its query waiting on a connection.
    expect(await Promise.all(Array.from({ length: size }, readiness))).toEqual(
      Array.from({ length: size }, () => 503),
    );
    proxy.resume();
    // Every connection is still taken.
    expect(await readiness()).toBe(503);
    let status = await readiness();
    for (
      const deadline = Date.now() + 15_000;
      status !== 200 && Date.now() < deadline;
    ) {
      await sleep(500);
      status = await readiness();
    }
    expect(status).toBe(200);
  });
});

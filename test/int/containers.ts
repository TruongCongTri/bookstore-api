import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import {
  GenericContainer,
  type StartedTestContainer,
  Wait,
} from 'testcontainers';
import { isRecord } from '../support';

// The images docker-compose.yml runs.
const POSTGRES_IMAGE = 'postgres:18-alpine';
const VALKEY_IMAGE = 'valkey/valkey:8-alpine';

const LOOPBACK = '127.0.0.1';

/** On every container the tests start: `docker ps -a --filter label=bookstore-api.int` finds what a crashed run left. */
const LABELS = { 'bookstore-api.int': 'true' };

/** The two roles the roles script creates in the tests' database. */
export const MIGRATOR = {
  user: 'bookstore_migrator',
  password: 'migrator-test',
};
export const APP = { user: 'bookstore_app', password: 'app-test' };

// Testcontainers publishes a container's ports on every interface, and starts Ryuk, a container of its
// own whose port can't be moved, to remove the others after a crash. The tests' containers publish on
// 127.0.0.1 only, as docker-compose.yml does, and do without Ryuk: whoever starts one stops it.

/** Makes Docker publish the ports Testcontainers bound on 127.0.0.1 only. */
function publishOnLoopback(hostConfig: { PortBindings?: unknown }): void {
  const bindings = hostConfig.PortBindings;
  if (!isRecord(bindings)) {
    throw new Error('Expected the container to publish its ports');
  }
  hostConfig.PortBindings = Object.fromEntries(
    Object.entries(bindings).map(([port, list]) => [
      port,
      Array.isArray(list)
        ? list.map((binding: unknown) =>
            isRecord(binding) ? { ...binding, HostIp: LOOPBACK } : binding,
          )
        : list,
    ]),
  );
}

class LoopbackPostgreSqlContainer extends PostgreSqlContainer {
  protected override async beforeContainerCreated(): Promise<void> {
    await super.beforeContainerCreated?.();
    publishOnLoopback(this.hostConfig);
  }
}

class LoopbackContainer extends GenericContainer {
  protected override async beforeContainerCreated(): Promise<void> {
    await super.beforeContainerCreated?.();
    publishOnLoopback(this.hostConfig);
  }
}

/** Postgres with a `bookstore` database. Reach it with `adminUrlOf()`. */
export function startPostgres(): Promise<StartedPostgreSqlContainer> {
  return new LoopbackPostgreSqlContainer(POSTGRES_IMAGE)
    .withDatabase('bookstore')
    .withLabels(LABELS)
    .withAutoCleanup(false)
    .start();
}

export function startValkey(): Promise<StartedTestContainer> {
  return new LoopbackContainer(VALKEY_IMAGE)
    .withExposedPorts(6379)
    .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
    .withLabels(LABELS)
    .withAutoCleanup(false)
    .start();
}

export async function stopContainers(
  containers: StartedTestContainer[],
): Promise<void> {
  await Promise.all(containers.map((container) => container.stop()));
}

/** The URL of the container's `bookstore` database, logged in as its superuser. */
export function adminUrlOf(postgres: StartedPostgreSqlContainer): string {
  // Testcontainers names the host `localhost`, which Node tries on ::1 first.
  const parsed = new URL(postgres.getConnectionUri());
  parsed.hostname = LOOPBACK;
  return parsed.toString();
}

export function redisUrlOf(valkey: StartedTestContainer): string {
  return `redis://${LOOPBACK}:${valkey.getMappedPort(6379)}`;
}

/** The same database, logged in as another role. */
export function withLogin(
  url: string,
  login: { user: string; password: string },
): string {
  const parsed = new URL(url);
  parsed.username = login.user;
  parsed.password = login.password;
  return parsed.toString();
}

/** The same server and role, on another database. */
export function onDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

// The global setup and teardown run in the same process, but not always with the same module registry.
const KEPT = Symbol.for('bookstore-api.int.containers');

export function keepContainers(containers: StartedTestContainer[]): void {
  Reflect.set(globalThis, KEPT, containers);
}

export function keptContainers(): StartedTestContainer[] {
  const kept: unknown = Reflect.get(globalThis, KEPT);
  return Array.isArray(kept) ? kept.filter(isStartedContainer) : [];
}

function isStartedContainer(value: unknown): value is StartedTestContainer {
  return (
    typeof value === 'object' &&
    value !== null &&
    'stop' in value &&
    typeof value.stop === 'function'
  );
}

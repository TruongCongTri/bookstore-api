import { Client } from 'pg';

type IntVariable =
  'INT_ADMIN_URL' | 'MIGRATION_DATABASE_URL' | 'DATABASE_URL' | 'REDIS_URL';

/** A URL test/int/global-setup.ts set. The database URLs name the test file's own copy (test/int/own-database.ts). */
export function intEnv(name: IntVariable): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set: run these tests with npm run test:int`,
    );
  }
  return value;
}

/** Runs `work` on a connection of its own, closed afterwards. */
export async function withClient<T>(
  url: string,
  work: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

/** What the promise rejected with, or undefined if it resolved. */
export async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return error;
  }
}

/** The SQLSTATE of the Postgres error behind `error`, which Drizzle wraps, cause after cause. */
export function sqlStateOf(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 10 && current instanceof Error; depth += 1) {
    if (
      'code' in current &&
      typeof current.code === 'string' &&
      /^[0-9A-Z]{5}$/.test(current.code)
    ) {
      return current.code;
    }
    current = current.cause;
  }
  return undefined;
}

/** Runs `work`, and collects what the process writes to stdout and stderr meanwhile instead of printing it. */
export async function captureOutput<T>(
  work: () => Promise<T>,
): Promise<{ result: T; output: string }> {
  let output = '';
  const capture = (chunk: string | Uint8Array): boolean => {
    output +=
      typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
    return true;
  };
  const stdout = jest
    .spyOn(process.stdout, 'write')
    .mockImplementation(capture);
  const stderr = jest
    .spyOn(process.stderr, 'write')
    .mockImplementation(capture);
  try {
    const result = await work();
    return { result, output };
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
}

/** A one-shot signal between two concurrent pieces of a test. */
export function signal(): { fire: () => void; fired: Promise<void> } {
  let resolve: () => void = () => undefined;
  const fired = new Promise<void>((done) => {
    resolve = done;
  });
  return { fire: () => resolve(), fired };
}

/**
 * `promise`'s outcome, in a promise that never rejects. For a request a failed expectation could leave
 * in flight: rejected after the test, with no handler, it would crash the run before the global teardown
 * removes the containers.
 */
export function settle<T>(
  promise: Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  return promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
}

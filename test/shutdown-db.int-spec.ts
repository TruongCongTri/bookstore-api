import { setTimeout as sleep } from 'node:timers/promises';
import { settle } from './int/support';
import {
  isRecord,
  nextMessage,
  startTs,
  stop,
  within,
  type TsProcess,
} from './support';

const isListening = (message: unknown): message is { url: string } =>
  isRecord(message) && typeof message.url === 'string';
const isRequestStarted = (message: unknown): message is 'request-started' =>
  message === 'request-started';

describe('Shutting down on SIGTERM, with the database', () => {
  let server: TsProcess | undefined;

  afterAll(() => stop(server));

  it('fails readiness for the grace period while still serving, lets a request that queries Postgres finish, then exits', async () => {
    server = startTs('test/fixtures/db-server.ts', {
      ...process.env,
      SHUTDOWN_GRACE_MS: '1000',
    });
    const listening = await within(
      nextMessage(server.child, isListening),
      30_000,
    );
    if (listening === 'timed out') {
      throw new Error(`The server didn't start:\n${server.output()}`);
    }
    const { url } = listening;
    expect((await fetch(`${url}/health/ready`)).status).toBe(200);

    const started = nextMessage(server.child, isRequestStarted);
    const answer = settle(fetch(`${url}/slow-query`));
    if ((await within(started, 10_000)) === 'timed out') {
      throw new Error(`The slow request didn't start:\n${server.output()}`);
    }
    server.child.send('SIGTERM');
    await sleep(300);

    const [readiness, quick] = await Promise.all([
      fetch(`${url}/health/ready`),
      fetch(`${url}/quick`),
    ]);
    expect(readiness.status).toBe(503);
    expect(quick.status).toBe(200);

    // It queried Postgres after the server began closing: the pool was still open.
    const outcome = await answer;
    if (!outcome.ok) {
      throw outcome.error;
    }
    expect(outcome.value.status).toBe(200);
    expect(await outcome.value.json()).toEqual({ queried: true });
    expect(await within(server.exited, 10_000)).not.toBe('timed out');
  });
});

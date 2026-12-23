import {
  isRecord,
  nextMessage,
  startTs,
  stop,
  within,
  type TsProcess,
} from './support';

// The server compiles with ts-node first, which takes several seconds.
jest.setTimeout(60_000);

const isListening = (message: unknown): message is { url: string } =>
  isRecord(message) && typeof message.url === 'string';
const isRequestStarted = (message: unknown): message is 'request-started' =>
  message === 'request-started';

describe('Shutting down on SIGTERM', () => {
  let server: TsProcess | undefined;

  afterAll(() => stop(server));

  it('lets a request in flight finish, then exits', async () => {
    server = startTs('test/fixtures/slow-server.ts', { ...process.env });
    const listening = await within(
      nextMessage(server.child, isListening),
      30_000,
    );
    if (listening === 'timed out') {
      throw new Error(`The server didn't start:\n${server.output()}`);
    }
    const started = nextMessage(server.child, isRequestStarted);
    const answer = fetch(`${listening.url}/slow`);
    await started;
    server.child.send('SIGTERM');

    const response = await answer;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ finished: true });
    expect(await within(server.exited, 10_000)).not.toBe('timed out');
  });
});

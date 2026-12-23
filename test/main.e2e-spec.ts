import { once } from 'node:events';
import { createServer, type Server } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  freePort,
  logLines,
  startTs,
  stop,
  within,
  type TsProcess,
} from './support';

// The API compiles with ts-node first, which takes several seconds.
jest.setTimeout(60_000);

/** The answer once the server takes connections, or undefined if the process exits or `ms` pass first. */
async function fetchOnceUp(
  api: TsProcess,
  url: string,
  init: RequestInit,
  ms: number,
): Promise<Response | undefined> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline && api.child.exitCode === null) {
    try {
      return await fetch(url, init);
    } catch {
      await sleep(200);
    }
  }
  return undefined;
}

describe('main.ts', () => {
  let api: TsProcess | undefined;
  let blocker: Server | undefined;

  afterEach(async () => {
    stop(api);
    if (blocker?.listening) {
      blocker.close();
      await once(blocker, 'close');
    }
  });

  it('listens on PORT with the setup the tests share: security headers, the request id and JSON logs', async () => {
    const port = await freePort();
    api = startTs('src/main.ts', { ...process.env, PORT: String(port) });
    const response = await fetchOnceUp(
      api,
      `http://127.0.0.1:${port}/health/live`,
      { headers: { 'X-Request-Id': 'from-main' } },
      30_000,
    );
    if (response === undefined) {
      throw new Error(`The API didn't answer:\n${api.output()}`);
    }
    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBe('from-main');
    expect(response.headers.get('content-security-policy')).toContain(
      "default-src 'self'",
    );
    expect(response.headers.get('x-powered-by')).toBeNull();
    const lines = logLines(api.output());
    expect(lines.json.length).toBeGreaterThan(0);
    expect(lines.other).toEqual([]);
  });

  it('exits with code 1 and a JSON fatal line when PORT is taken', async () => {
    blocker = createServer().listen(0);
    await once(blocker, 'listening');
    const address = blocker.address();
    if (address === null || typeof address === 'string') {
      throw new Error('The blocking server has no TCP port');
    }
    api = startTs('src/main.ts', {
      ...process.env,
      PORT: String(address.port),
    });
    expect(await within(api.exited, 30_000)).toBe(1);
    const fatal = logLines(api.output()).json.filter(
      (line) => line.level === 'fatal',
    );
    expect(fatal).toEqual([
      expect.objectContaining({ message: 'The API failed to start' }),
    ]);
    expect(JSON.stringify(fatal)).toContain('EADDRINUSE');
  });
});

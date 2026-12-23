import { Controller, Get, Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './create-test-app';
import { logLines } from './support';

@Controller('test/logs')
class LoggingController {
  private readonly logger = new Logger(LoggingController.name);

  @Get()
  handle(): { logged: number } {
    this.logger.log('Handling the request');
    this.logger.warn('Signing in', {
      email: 'reader@example.com',
      password: 'hunter2',
      headers: { authorization: 'Bearer secret-token' },
    });
    return { logged: 2 };
  }
}

// Node's own warnings, not the app's: the first use of the test runner's --experimental-vm-modules prints one.
const NODE_WARNING = /^\(node:\d+\) |^\(Use `node --trace-warnings/;

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Sends GET /test/logs, and collects what is written to stdout and stderr meanwhile instead of printing it. */
async function getLogs(app: NestExpressApplication, requestId?: string) {
  let written = '';
  const capture = (chunk: string | Uint8Array): boolean => {
    written +=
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
    const call = request(app.getHttpServer()).get('/test/logs');
    const response = await (
      requestId === undefined ? call : call.set('X-Request-Id', requestId)
    ).expect(200);
    const returnedId: unknown = response.headers['x-request-id'];
    const { json, other } = logLines(written);
    const text = other.filter((line) => !NODE_WARNING.test(line));
    return { returnedId, lines: { json, text } };
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
}

describe('The request id in the logs', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [LoggingController] });
  });

  afterAll(async () => {
    await app.close();
  });

  it("writes every log line of a request as JSON carrying the caller's X-Request-Id, and returns that id", async () => {
    const { returnedId, lines } = await getLogs(app, 'abc');
    expect(lines.text).toEqual([]);
    expect(lines.json.map((line) => line.traceId)).toEqual(['abc', 'abc']);
    expect(returnedId).toBe('abc');
  });

  it.each([
    ['is missing', undefined],
    ['is longer than 128 characters', 'a'.repeat(129)],
    ['has characters other than letters, digits and ._:-', 'abc def'],
  ])(
    'gives a request whose X-Request-Id %s a new id, on every line and in the response',
    async (_case, requestId) => {
      const { returnedId, lines } = await getLogs(app, requestId);
      expect(returnedId).toEqual(expect.stringMatching(UUID_V7));
      expect(lines.json.map((line) => line.traceId)).toEqual([
        returnedId,
        returnedId,
      ]);
    },
  );

  it('masks passwords, tokens and personal data in what a line logs', async () => {
    const { lines } = await getLogs(app, 'abc');
    const text = lines.json.map((line) => JSON.stringify(line)).join('\n');
    expect(text).toContain('[REDACTED]');
    expect(text).not.toContain('hunter2');
    expect(text).not.toContain('secret-token');
    expect(text).not.toContain('reader@example.com');
  });
});

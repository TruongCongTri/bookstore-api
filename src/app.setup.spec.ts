import { createLogger } from './app.setup';

/** Runs `log`, and returns what it wrote to stdout instead of printing it. */
function stdoutOf(log: () => void): string {
  let written = '';
  const capture = (chunk: string | Uint8Array): boolean => {
    written +=
      typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
    return true;
  };
  const stdout = jest
    .spyOn(process.stdout, 'write')
    .mockImplementation(capture);
  try {
    log();
  } finally {
    stdout.mockRestore();
  }
  return written;
}

describe('The logger', () => {
  // The app's own secrets, by the names they have where they could be logged: Observe's options, the
  // environment, a database pool's options, and the header that carries a proxy's credentials.
  it.each([
    'appKey',
    'appSecret',
    'OBSERVE_APP_KEY',
    'OBSERVE_APP_SECRET',
    'DATABASE_URL',
    'connectionString',
    'proxy-authorization',
  ])('masks %s in what a line logs', (field) => {
    const value = `kept-out-of-logs-${field}`;
    const written = stdoutOf(() =>
      createLogger().log('Configured', { [field]: value }),
    );
    expect(written.trim().split('\n')).toHaveLength(1);
    expect(written).toContain('[REDACTED]');
    expect(written).not.toContain(value);
  });
});

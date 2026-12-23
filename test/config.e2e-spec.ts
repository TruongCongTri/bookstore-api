import {
  freePort,
  logLines,
  startTs,
  stop,
  within,
  type TsProcess,
} from './support';

// Each boot compiles the app with ts-node first, which takes several seconds.
jest.setTimeout(60_000);
const BOOT_DEADLINE_MS = 30_000;

interface Boot {
  code: number | null | 'timed out';
  output: string;
}

const started: TsProcess[] = [];

/** Starts src/main.ts in the test environment, with `changes` applied (undefined removes a variable), until it exits. */
async function bootMain(
  changes: Record<string, string | undefined>,
): Promise<Boot> {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(await freePort()),
  };
  for (const [name, value] of Object.entries(changes)) {
    if (value === undefined) {
      delete env[name];
    } else {
      env[name] = value;
    }
  }
  const api = startTs('src/main.ts', env);
  started.push(api);
  const code = await within(api.exited, BOOT_DEADLINE_MS);
  return { code, output: api.output() };
}

/** Its error and fatal log lines, as JSON. */
function errorLines(boot: Boot): string {
  return logLines(boot.output)
    .json.filter((line) => line.level === 'error' || line.level === 'fatal')
    .map((line) => JSON.stringify(line))
    .join('\n');
}

describe('Booting with a missing or malformed variable', () => {
  let missing: Boot;
  let malformed: Boot;

  beforeAll(async () => {
    [missing, malformed] = await Promise.all([
      bootMain({ DATABASE_URL: undefined }),
      bootMain({
        DATABASE_URL:
          'postgres://bookstore:kept-out-of-logs@localhost:5433 bookstore',
      }),
    ]);
  });

  afterAll(() => started.forEach(stop));

  it('exits with code 1 and an error naming DATABASE_URL when it is missing', () => {
    expect(missing.code).toBe(1);
    expect(errorLines(missing)).toContain('DATABASE_URL');
  });

  it('exits with code 1 and an error naming DATABASE_URL, but not its value, when it is malformed', () => {
    expect(malformed.code).toBe(1);
    expect(errorLines(malformed)).toContain('DATABASE_URL');
    expect(malformed.output).not.toContain('kept-out-of-logs');
  });
});

import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { join } from 'node:path';

const ROOT = join(__dirname, '..');

export interface TsProcess {
  child: ChildProcess;
  /** Everything it has written to stdout and stderr so far. */
  output(): string;
  /** Its exit code, once it has exited and its output is complete (null when a signal ended it). */
  exited: Promise<number | null>;
}

/**
 * Starts a TypeScript entry point (a path from the repo's root) in a child Node process, compiled on the
 * fly by ts-node, with an IPC channel.
 */
export function startTs(entry: string, env: NodeJS.ProcessEnv): TsProcess {
  const child = fork(join(ROOT, entry), [], {
    cwd: ROOT,
    env,
    execArgv: ['-r', 'ts-node/register/transpile-only'],
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  let output = '';
  const collect = (chunk: string) => {
    output += chunk;
  };
  child.stdout?.setEncoding('utf8').on('data', collect);
  child.stderr?.setEncoding('utf8').on('data', collect);
  const exited = new Promise<number | null>((resolve) =>
    child.once('close', (code: number | null) => resolve(code)),
  );
  return { child, output: () => output, exited };
}

/** Kills the process if it's still running. */
export function stop(target: TsProcess | undefined): void {
  const child = target?.child;
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill();
  }
}

/** The promise's value, or 'timed out' once `ms` have passed. */
export async function within<T>(
  promise: Promise<T>,
  ms: number,
): Promise<T | 'timed out'> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<'timed out'>((resolve) => {
    timer = setTimeout(() => resolve('timed out'), ms);
  });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** The first message from the child that `accept` takes. */
export function nextMessage<T>(
  child: ChildProcess,
  accept: (message: unknown) => message is T,
): Promise<T> {
  return new Promise((resolve) => {
    const listener = (message: unknown) => {
      if (accept(message)) {
        child.off('message', listener);
        resolve(message);
      }
    };
    child.on('message', listener);
  });
}

/** A TCP port nothing listens on right now. */
export async function freePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  server.close();
  await once(server, 'close');
  if (address === null || typeof address === 'string') {
    throw new Error('The probe server has no TCP port');
  }
  return address.port;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The non-empty lines of some output: those that are JSON objects, parsed, and the others as they are. */
export function logLines(output: string): {
  json: Record<string, unknown>[];
  other: string[];
} {
  const json: Record<string, unknown>[] = [];
  const other: string[] = [];
  for (const line of output.split(/\r?\n/)) {
    if (line.trim() === '') {
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      parsed = undefined;
    }
    if (isRecord(parsed)) {
      json.push(parsed);
    } else {
      other.push(line);
    }
  }
  return { json, other };
}

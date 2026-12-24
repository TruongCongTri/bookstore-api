import { runInNewContext } from 'node:vm';
import { causesOf, errorCodeOf, failureReasonOf } from './errors';

describe('Reading an error', () => {
  it('finds the code on a cause, even one from another realm', () => {
    // Node's own modules make errors like this one: a different Error, so instanceof Error is false.
    const cause: unknown = runInNewContext(
      "Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), { code: 'ECONNREFUSED' })",
    );
    const error = new Error('Failed query: select 1', { cause });
    expect(errorCodeOf(error)).toBe('ECONNREFUSED');
    expect(failureReasonOf(error)).toBe('ECONNREFUSED');
  });

  it("gives the innermost cause's message when no error has a code", () => {
    const error = new Error('Failed query: select 1', {
      cause: new Error('Connection terminated unexpectedly'),
    });
    expect(errorCodeOf(error)).toBeUndefined();
    expect(failureReasonOf(error)).toBe('Connection terminated unexpectedly');
  });

  it('stops on a cycle of causes', () => {
    const first = new Error('first');
    first.cause = new Error('second', { cause: first });
    expect(causesOf(first)).toHaveLength(10);
    expect(errorCodeOf(first)).toBeUndefined();
  });

  it('reads a thrown value that is not an error', () => {
    expect(causesOf('timed out')).toEqual([]);
    expect(failureReasonOf('timed out')).toBe('timed out');
  });
});

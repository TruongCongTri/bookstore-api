/**
 * An error and its causes, outermost first. Read by shape, not with `instanceof Error`: an error from
 * Node's own modules can come from another realm (Jest's sandbox, for one).
 */
export function causesOf(error: unknown): object[] {
  const chain: object[] = [];
  let current = error;
  // Causes can form a cycle: stop after a few.
  while (typeof current === 'object' && current !== null && chain.length < 10) {
    chain.push(current);
    current = 'cause' in current ? current.cause : undefined;
  }
  return chain;
}

/**
 * The first `code` on `error` or its causes: a SQLSTATE such as `23505`, or a system code such as
 * `ECONNREFUSED`. Safe to log where the error's message isn't, since a message can quote data.
 */
export function errorCodeOf(error: unknown): string | undefined {
  for (const link of causesOf(error)) {
    if ('code' in link && typeof link.code === 'string') {
      return link.code;
    }
  }
  return undefined;
}

/**
 * Why a connection or a fixed query failed, for a log line: the error's code, or else the message of its
 * innermost cause, which says what went wrong where the outer ones say what was being done. Not for a
 * query with parameters, whose errors can quote them.
 */
export function failureReasonOf(error: unknown): string {
  const code = errorCodeOf(error);
  if (code !== undefined) {
    return code;
  }
  const messages = causesOf(error).flatMap((link) =>
    'message' in link && typeof link.message === 'string' ? [link.message] : [],
  );
  return messages.at(-1) ?? String(error);
}

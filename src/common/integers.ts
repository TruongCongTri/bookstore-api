/** The range of Postgres's `integer`, which holds the public ids. */
export const INT4_MIN = -2_147_483_648;
export const INT4_MAX = 2_147_483_647;

/** Whether `value` is an integer that Postgres's `integer` holds. */
export function isInt4(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= INT4_MIN &&
    value <= INT4_MAX
  );
}

/**
 * An integer from a request's text: digits, after a minus at most, or else NaN, which `@IsInt()` refuses (`Number()`
 * would also read `0x10`, `1e1` and ` 10`). What isn't text, such as a repeated parameter's array, stays as it is, for
 * the rules to refuse.
 */
export function integerFrom(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  return /^-?\d+$/.test(value) ? Number(value) : Number.NaN;
}

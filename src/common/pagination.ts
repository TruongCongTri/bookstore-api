import { isInt4 } from './integers';
import type { PageMetaDto } from './page.dto';
import { ValidationFailedException } from './validation';

/**
 * The types a key's values take, each as Postgres takes it, so that a cursor written by hand can't reach a query with a
 * value Postgres refuses: an integer that its `integer` holds, a text without NUL, a UUID, or a timestamp as ISO 8601
 * text in UTC.
 */
export type KeyType = 'integer' | 'string' | 'uuid' | 'timestamp';

/** Where a row sits in a sort: its values of the sort's columns, then of a unique tiebreaker such as the id. */
export type Key = readonly (string | number)[];

/** A page of a list, as the API answers it. */
export interface Page<T> {
  data: T[];
  meta: PageMetaDto;
}

/** A list's sorts and the cursors of its pages. */
export interface ListDefinition<S extends string> {
  /** Names the list in its cursors, so one list's cursor is a 400 on another. */
  readonly name: string;
  /** The sorts the list takes, for its query DTO's `@IsIn`. */
  readonly sorts: readonly S[];
  /**
   * The key the page's rows come after, from the query's cursor, or undefined for the first page. A cursor this list
   * didn't give for this sort is a 400 naming `cursor`.
   */
  after(query: { cursor?: string; sort: S }): Key | undefined;
  /**
   * The page: at most `limit` of the rows, and a cursor after the last of them when there are more. Read `limit + 1`
   * rows, after the key `after()` gave, in the sort's order: the extra one only shows that a next page exists.
   * `keyOf` gives a row's key in the query's sort.
   */
  page<Row>(
    rows: readonly Row[],
    query: { limit: number; sort: S },
    keyOf: (row: Row) => Key,
  ): Page<Row>;
}

/**
 * A cursor is base64url JSON: the format's version, the list, the sort, and the key of the last row shown. It isn't
 * signed. It's read back strictly, so the key a query gets always has the sort's types, and a cursor written by hand can
 * only start a page elsewhere in the same list.
 */
const VERSION = 1;

/** As `PageQueryDto` caps `cursor`. */
const MAX_CURSOR_LENGTH = 1024;

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?Z$/;

/** A timestamp Postgres reads: the format, and a day and time that exist. */
function isTimestamp(value: unknown): boolean {
  const match = typeof value === 'string' ? TIMESTAMP.exec(value) : null;
  if (match === null) {
    return false;
  }
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return (
    year >= 1000 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute &&
    date.getUTCSeconds() === second
  );
}

const FITS: Record<KeyType, (value: unknown) => boolean> = {
  integer: isInt4,
  string: (value) => typeof value === 'string' && !value.includes('\u0000'),
  uuid: (value) => typeof value === 'string' && UUID.test(value),
  timestamp: isTimestamp,
};

function fits(key: unknown, types: readonly KeyType[]): key is Key {
  return (
    Array.isArray(key) &&
    key.length === types.length &&
    types.every((type, index) => FITS[type](key[index]))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The key in `cursor`, if it's one this list gave for this sort. */
function keyIn(
  cursor: string,
  list: string,
  sort: string,
  types: readonly KeyType[],
): Key | undefined {
  if (cursor.length > MAX_CURSOR_LENGTH || !BASE64URL.test(cursor)) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
  if (
    !isRecord(parsed) ||
    Object.keys(parsed).length !== 4 ||
    parsed.v !== VERSION ||
    parsed.l !== list ||
    parsed.s !== sort
  ) {
    return undefined;
  }
  return fits(parsed.k, types) ? parsed.k : undefined;
}

/**
 * A list's cursor pagination: keyset, on a fixed order per sort with a unique tiebreaker. `sorts` names each sort the
 * list takes, with the types of its key, such as `{ newest: ['timestamp', 'integer'] }` for the publication date, then
 * the id. A module reads `limit + 1` rows after `after(query)`'s key, and answers `page(rows, query, keyOf)`.
 */
export function defineList<S extends string>(
  name: string,
  sorts: Record<S, readonly KeyType[]>,
): ListDefinition<S> {
  const names: S[] = [];
  for (const sort in sorts) {
    names.push(sort);
  }
  const typesOf = (sort: S): readonly KeyType[] => {
    if (!Object.hasOwn(sorts, sort)) {
      throw new Error(
        `The ${name} list has no sort ${sort}: check the query DTO's @IsIn`,
      );
    }
    return sorts[sort];
  };
  return {
    name,
    sorts: names,
    after({ cursor, sort }) {
      if (cursor === undefined) {
        return undefined;
      }
      const key = keyIn(cursor, name, sort, typesOf(sort));
      if (key === undefined) {
        throw new ValidationFailedException([
          {
            field: 'cursor',
            message:
              'cursor must be the nextCursor of a page of this list, in the same sort',
          },
        ]);
      }
      return key;
    },
    page(rows, { limit, sort }, keyOf) {
      const data = rows.slice(0, limit);
      const last = data.at(-1);
      if (rows.length <= limit || last === undefined) {
        return { data, meta: { nextCursor: null, limit } };
      }
      const key = keyOf(last);
      // The cursors this list gives are those it reads back.
      if (!fits(key, typesOf(sort))) {
        throw new Error(
          `A ${name} row's key doesn't have the types of the ${sort} sort`,
        );
      }
      const cursor = { v: VERSION, l: name, s: sort, k: key };
      return {
        data,
        meta: {
          nextCursor: Buffer.from(JSON.stringify(cursor)).toString('base64url'),
          limit,
        },
      };
    },
  };
}

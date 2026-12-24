import { SQL } from 'drizzle-orm';
import { getTableConfig, PgDialect, pgTable } from 'drizzle-orm/pg-core';
import { amount, currency, id, timestamptz, version } from './columns';

const example = pgTable('example', {
  id: id(),
  at: timestamptz(),
  priceMinor: amount(),
  currency: currency(),
  version: version(),
});

function column(name: string) {
  const found = getTableConfig(example).columns.find(
    (each) => each.name === name,
  );
  if (!found) {
    throw new Error(`No column ${name}`);
  }
  return found;
}

/** A column's default as Postgres receives it. */
function defaultOf(name: string): unknown {
  const value = column(name).default;
  return value instanceof SQL ? new PgDialect().sqlToQuery(value).sql : value;
}

describe('The column conventions', () => {
  it('make the id a UUIDv7 primary key, given by Postgres', () => {
    expect(column('id').getSQLType()).toBe('uuid');
    expect(column('id').primary).toBe(true);
    expect(defaultOf('id')).toBe('uuidv7()');
  });

  it('store a point in time as timestamptz, read as a Date', () => {
    expect(column('at').getSQLType()).toBe('timestamp with time zone');
    expect(column('at').mapFromDriverValue('2026-12-24 10:00:00+07')).toEqual(
      new Date('2026-12-24T03:00:00Z'),
    );
  });

  it('read an amount of minor units as an exact number, up to 2^53 - 1', () => {
    expect(column('priceMinor').getSQLType()).toBe('bigint');
    expect(column('priceMinor').mapFromDriverValue('9007199254740991')).toBe(
      Number.MAX_SAFE_INTEGER,
    );
  });

  it('store a currency as its three-letter code', () => {
    expect(column('currency').getSQLType()).toBe('char(3)');
  });

  it('start a version at 1', () => {
    expect(column('version').getSQLType()).toBe('integer');
    expect(column('version').notNull).toBe(true);
    expect(defaultOf('version')).toBe(1);
  });
});

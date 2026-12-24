import { sql } from 'drizzle-orm';
import { bigint, char, integer, timestamp, uuid } from 'drizzle-orm/pg-core';

// The schema's conventions (docs/guide.md, "Data model"). A column takes its name from its key, in
// snake_case: `priceMinor: amount()` is the column price_minor.

/** A UUIDv7 primary key, made by Postgres 18's uuidv7(): ids follow creation order, so inserts land at the end of the index. */
export const id = () =>
  uuid()
    .primaryKey()
    .default(sql`uuidv7()`);

/** A point in time, stored as timestamptz and read as a Date. */
export const timestamptz = () => timestamp({ withTimezone: true });

/**
 * An amount in a currency's minor units (`minorUnits()` says how many a currency has), read as a number:
 * exact below 2^53, where pg would hand bigint over as a string.
 */
export const amount = () => bigint({ mode: 'number' });

/** An ISO 4217 currency code, such as VND. */
export const currency = () => char({ length: 3 });

/** Optimistic locking for what admins edit: an update compares the version it read, and adds 1. */
export const version = () => integer().notNull().default(1);

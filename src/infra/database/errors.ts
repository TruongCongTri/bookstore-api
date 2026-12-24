import { DatabaseError } from 'pg';
import { causesOf } from '../../common/errors';

/**
 * The Postgres error behind `error`, if there is one. Drizzle wraps each in a `DrizzleQueryError`, whose
 * message holds the query's parameters: log its SQLSTATE (`code`) and names, never a message.
 */
export function databaseErrorOf(error: unknown): DatabaseError | undefined {
  return causesOf(error).find(
    (link): link is DatabaseError => link instanceof DatabaseError,
  );
}

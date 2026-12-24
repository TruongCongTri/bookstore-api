// The integration tests' own table, built with the schema's conventions. Its migration is generated:
// npx drizzle-kit generate --config test/fixtures/drizzle.config.ts
import { sql } from 'drizzle-orm';
import { check, integer, pgTable, text } from 'drizzle-orm/pg-core';
import {
  amount,
  currency,
  id,
  timestamptz,
  version,
} from '../../src/infra/database/columns';

export const things = pgTable(
  'things',
  {
    id: id(),
    name: text().notNull().unique(),
    stock: integer().notNull(),
    priceMinor: amount().notNull(),
    currency: currency().notNull(),
    version: version(),
    createdAt: timestamptz().notNull().defaultNow(),
  },
  (table) => [check('things_stock_not_negative', sql`${table.stock} >= 0`)],
);

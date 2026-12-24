import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';

/** What `@InjectDrizzle()` gives: Drizzle over a `pg` pool, connected as the app's role. */
export type Database = NodePgDatabase & { $client: Pool };

/** What `Transactions.run()` hands its work. Every read and write inside the transaction goes through it. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { join } from 'node:path';
import { Pool } from 'pg';
import type { StartedTestContainer } from 'testcontainers';
import { ensureRoles } from '../../drizzle/roles';
import {
  APP,
  MIGRATOR,
  adminUrlOf,
  keepContainers,
  redisUrlOf,
  startPostgres,
  startValkey,
  stopContainers,
  withLogin,
} from './containers';

/**
 * Starts the Postgres and the Redis (Valkey) the integration tests share, creates the two roles with the
 * roles script, and applies the tests' migration as the migration role, to the database that each test
 * file then gets a copy of (test/int/own-database.ts). The test files inherit what it sets: DATABASE_URL
 * (the app's role), MIGRATION_DATABASE_URL, REDIS_URL, and INT_ADMIN_URL (the container's superuser, for
 * what a test sets up behind the app's back), the database URLs pointed at the file's copy.
 */
export default async function globalSetup(): Promise<void> {
  const started: StartedTestContainer[] = [];
  try {
    const postgres = await startPostgres();
    started.push(postgres);
    const valkey = await startValkey();
    started.push(valkey);

    const adminUrl = adminUrlOf(postgres);
    const migrationUrl = withLogin(adminUrl, MIGRATOR);
    const appUrl = withLogin(adminUrl, APP);
    await ensureRoles({ adminUrl, migrationUrl, appUrl });

    const pool = new Pool({ connectionString: migrationUrl, max: 1 });
    try {
      await migrate(drizzle({ client: pool }), {
        migrationsFolder: join(__dirname, '..', 'fixtures', 'migrations'),
      });
    } finally {
      await pool.end();
    }

    process.env.INT_ADMIN_URL = adminUrl;
    process.env.MIGRATION_DATABASE_URL = migrationUrl;
    process.env.DATABASE_URL = appUrl;
    process.env.REDIS_URL = redisUrlOf(valkey);
    keepContainers(started);
  } catch (error) {
    // Jest skips the global teardown when the setup fails.
    await stopContainers(started);
    throw error;
  }
}

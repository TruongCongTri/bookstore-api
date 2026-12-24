// Gives each integration test file a database of its own: a copy of the one test/int/global-setup.ts
// prepared, made before the file's own hooks run. Jest loads this before the test file (jest-int.json's
// setupFilesAfterEnv), so the URLs below name the copy before the file imports the app. Each test file
// has an environment of its own, so the change stays with it.
import { randomBytes } from 'node:crypto';
import { onDatabase } from './containers';
import { intEnv, withClient } from './support';

const template = new URL(intEnv('INT_ADMIN_URL')).pathname.slice(1);
const database = `int_${randomBytes(6).toString('hex')}`;

for (const name of [
  'INT_ADMIN_URL',
  'MIGRATION_DATABASE_URL',
  'DATABASE_URL',
] as const) {
  process.env[name] = onDatabase(intEnv(name), database);
}

beforeAll(async () => {
  // From the server's `postgres` database: Postgres copies a database only while no one else is
  // connected to it.
  await withClient(onDatabase(intEnv('INT_ADMIN_URL'), 'postgres'), (admin) =>
    admin.query(`CREATE DATABASE ${database} TEMPLATE ${template}`),
  );
});

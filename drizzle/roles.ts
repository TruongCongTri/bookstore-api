import { createHash, createHmac, pbkdf2Sync, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { Client, escapeIdentifier, escapeLiteral } from 'pg';

/**
 * The API's two database roles, made or brought back to this shape by `npm run db:roles`:
 *
 * - The migration role (MIGRATION_DATABASE_URL) owns the schema. drizzle-kit creates and alters tables as
 *   it, and a migration that waits for a lock gives up after 5 s instead of holding up every query queued
 *   behind it.
 * - The app's role (DATABASE_URL) reads and writes rows, and can't create, alter or drop a table.
 *
 * The admin role (DATABASE_ADMIN_URL) runs the script: the compose superuser locally, the database's
 * default user on Render. All three log in to the same database. When a role can't be brought back to this
 * shape, the script refuses and changes nothing.
 */
export interface RoleUrls {
  adminUrl: string;
  migrationUrl: string;
  appUrl: string;
}

// Plain lowercase names need no quoting anywhere they're typed.
const ROLE_NAME = /^[a-z_][a-z0-9_]*$/;
// Printable ASCII, which Postgres's SASLprep leaves as it is, so the verifier below matches the password.
const PASSWORD = /^[\x20-\x7e]+$/;
const LOCK_TIMEOUT = '5s';

interface Login {
  user: string;
  password: string;
  database: string;
}

function loginOf(name: string, url: string): Login {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // Not rethrown: the URL's error carries the URL, password included.
    throw new Error(`${name} is not a URL`);
  }
  const login = {
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.slice(1)),
  };
  if (login.database === '') {
    throw new Error(`${name} names no database`);
  }
  return login;
}

function checkNewRole(name: string, login: Login): void {
  if (!ROLE_NAME.test(login.user)) {
    throw new Error(
      `${name}'s user must be lowercase letters, digits and underscores`,
    );
  }
  if (!PASSWORD.test(login.password)) {
    throw new Error(`${name} needs a password of printable ASCII characters`);
  }
}

/**
 * What Postgres stores for a password: a SCRAM-SHA-256 verifier with its default 4096 iterations. Made
 * here, so that the password never reaches the server, whose log can hold the statements it runs.
 */
function scramVerifier(password: string): string {
  const iterations = 4096;
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  const clientKey = createHmac('sha256', salted).update('Client Key').digest();
  const storedKey = createHash('sha256').update(clientKey).digest();
  const serverKey = createHmac('sha256', salted).update('Server Key').digest();
  const keys = `${storedKey.toString('base64')}:${serverKey.toString('base64')}`;
  return `SCRAM-SHA-256$${iterations}:${salt.toString('base64')}$${keys}`;
}

async function ensureLogin(client: Client, login: Login): Promise<void> {
  const { rowCount } = await client.query(
    'SELECT 1 FROM pg_roles WHERE rolname = $1',
    [login.user],
  );
  const verb = rowCount === 0 ? 'CREATE' : 'ALTER';
  const verifier = escapeLiteral(scramVerifier(login.password));
  await client.query(
    `${verb} ROLE ${escapeIdentifier(login.user)} WITH LOGIN PASSWORD ${verifier}`,
  );
}

/**
 * Refuses roles with more power than they should have. Since Postgres 16, only a superuser can take an
 * attribute such as CREATEROLE away, and Render's admin role isn't one. Run after the REVOKEs, it also
 * finds a right they couldn't take back: one the app's role has through another role, or from a grant
 * that another role made.
 */
async function refuseExtraPowers(
  client: Client,
  migrator: string,
  app: string,
): Promise<void> {
  const { rows } = await client.query(
    `SELECT format('%s has %s', rolname, array_to_string(array_remove(ARRAY[
              CASE WHEN rolsuper THEN 'SUPERUSER' END,
              CASE WHEN rolcreaterole THEN 'CREATEROLE' END,
              CASE WHEN rolcreatedb THEN 'CREATEDB' END,
              CASE WHEN rolreplication THEN 'REPLICATION' END,
              CASE WHEN rolbypassrls THEN 'BYPASSRLS' END], NULL), ', ')) AS problem
       FROM pg_roles
      WHERE rolname IN ($1, $2)
        AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
     UNION ALL
     SELECT format('%s is a member of %s, so it can alter the tables: REVOKE %s FROM %s', $2, $1, $1, $2)
      WHERE pg_has_role($2, $1, 'MEMBER')
     UNION ALL
     SELECT format('%s can create tables in schema public', $2)
      WHERE has_schema_privilege($2, 'public', 'CREATE')
     UNION ALL
     SELECT format('%s can create schemas in this database', $2)
      WHERE has_database_privilege($2, current_database(), 'CREATE')`,
    [migrator, app],
  );
  const problems = rows.map((row: unknown) =>
    typeof row === 'object' && row !== null && 'problem' in row
      ? String(row.problem)
      : 'an unreadable row',
  );
  if (problems.length > 0) {
    throw new Error(`Fix the roles first: ${problems.join('; ')}`);
  }
}

async function withClient(
  url: string,
  work: (client: Client) => Promise<void>,
): Promise<void> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await work(client);
  } finally {
    await client.end();
  }
}

export async function ensureRoles({
  adminUrl,
  migrationUrl,
  appUrl,
}: RoleUrls): Promise<void> {
  const admin = loginOf('DATABASE_ADMIN_URL', adminUrl);
  const migrator = loginOf('MIGRATION_DATABASE_URL', migrationUrl);
  const app = loginOf('DATABASE_URL', appUrl);
  if (new Set([admin.user, migrator.user, app.user]).size !== 3) {
    throw new Error(
      'DATABASE_ADMIN_URL, MIGRATION_DATABASE_URL and DATABASE_URL must log in as three different roles',
    );
  }
  if (migrator.database !== admin.database || app.database !== admin.database) {
    throw new Error(
      'DATABASE_ADMIN_URL, MIGRATION_DATABASE_URL and DATABASE_URL must name the same database',
    );
  }
  checkNewRole('MIGRATION_DATABASE_URL', migrator);
  checkNewRole('DATABASE_URL', app);

  const database = escapeIdentifier(admin.database);
  const owner = escapeIdentifier(migrator.user);
  const user = escapeIdentifier(app.user);

  await withClient(adminUrl, async (client) => {
    // One transaction, checked before it commits: when the script refuses, the connection closes without
    // COMMIT, and Postgres rolls it all back, the passwords included.
    await client.query('BEGIN');
    await ensureLogin(client, migrator);
    await ensureLogin(client, app);
    for (const statement of [
      `ALTER ROLE ${owner} SET lock_timeout = ${escapeLiteral(LOCK_TIMEOUT)}`,
      // CREATE on the database for drizzle-kit's own schema, `drizzle`, which records the migrations run.
      `GRANT CONNECT, CREATE ON DATABASE ${database} TO ${owner}`,
      `GRANT CONNECT ON DATABASE ${database} TO ${user}`,
      // Postgres 15 and later already keep it from PUBLIC.
      'REVOKE CREATE ON SCHEMA public FROM PUBLIC',
      // And from the app's role, should anyone have granted it: CREATE on the database makes schemas.
      `REVOKE CREATE ON SCHEMA public FROM ${user}`,
      `REVOKE CREATE ON DATABASE ${database} FROM ${user}`,
      `GRANT USAGE, CREATE ON SCHEMA public TO ${owner}`,
      `GRANT USAGE ON SCHEMA public TO ${user}`,
    ]) {
      await client.query(statement);
    }
    await refuseExtraPowers(client, migrator.user, app.user);
    await client.query('COMMIT');
  });

  // As the owner of the tables: the app's role reads and writes the rows of those that exist, and of
  // those that migrations create later.
  await withClient(migrationUrl, async (client) => {
    for (const statement of [
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${user}`,
      `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${user}`,
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${user}`,
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${user}`,
    ]) {
      await client.query(statement);
    }
  });
}

if (require.main === module) {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
  const { DATABASE_ADMIN_URL, MIGRATION_DATABASE_URL, DATABASE_URL } =
    process.env;
  if (!DATABASE_ADMIN_URL || !MIGRATION_DATABASE_URL || !DATABASE_URL) {
    console.error(
      'Set DATABASE_ADMIN_URL, MIGRATION_DATABASE_URL and DATABASE_URL.',
    );
    process.exitCode = 1;
  } else {
    ensureRoles({
      adminUrl: DATABASE_ADMIN_URL,
      migrationUrl: MIGRATION_DATABASE_URL,
      appUrl: DATABASE_URL,
    }).then(
      () => console.log('Roles ready.'),
      (error: unknown) => {
        // The message only: a driver's error can carry its connection options.
        console.error(error instanceof Error ? error.message : String(error));
        process.exitCode = 1;
      },
    );
  }
}

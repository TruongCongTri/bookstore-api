import { existsSync } from 'node:fs';
import { Client, escapeIdentifier, escapeLiteral } from 'pg';

export interface RoleUrls {
  adminUrl: string;
  migrationUrl: string;
  appUrl: string;
}

function userOf(url: string): { user: string; password: string } {
  const parsed = new URL(url);
  return {
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
  };
}

export async function ensureRoles({
  adminUrl,
  migrationUrl,
  appUrl,
}: RoleUrls): Promise<void> {
  const migrator = userOf(migrationUrl);
  const app = userOf(appUrl);
  const database = decodeURIComponent(new URL(migrationUrl).pathname.slice(1));
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    for (const { user, password } of [migrator, app]) {
      const { rowCount } = await client.query(
        'SELECT 1 FROM pg_roles WHERE rolname = $1',
        [user],
      );
      if (rowCount === 0) {
        await client.query(
          `CREATE ROLE ${escapeIdentifier(user)} WITH LOGIN PASSWORD ${escapeLiteral(password)}`,
        );
      }
    }
    await client.query(
      `GRANT CREATE ON DATABASE ${escapeIdentifier(database)} TO ${escapeIdentifier(migrator.user)}`,
    );
    await client.query(
      `GRANT USAGE, CREATE ON SCHEMA public TO ${escapeIdentifier(migrator.user)}`,
    );
    await client.query(
      `GRANT ${escapeIdentifier(migrator.user)} TO ${escapeIdentifier(app.user)}`,
    );
  } finally {
    await client.end();
  }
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
        console.error(error instanceof Error ? error.message : String(error));
        process.exitCode = 1;
      },
    );
  }
}

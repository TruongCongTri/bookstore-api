import { ConfigService } from '@nestjs/config';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { ensureRoles } from '../drizzle/roles';
import { AppModule } from '../src/app.module';
import { validateEnv } from '../src/config/env';
import type { Database } from '../src/infra/database/database';
import { MIGRATOR, onDatabase, withLogin } from './int/containers';
import { intEnv, rejectionOf, sqlStateOf, withClient } from './int/support';
import { within } from './support';

const ROOT = join(__dirname, '..');

/** A database of its own on the tests' server, with the roles script run on it. */
async function freshDatabase(label: string) {
  const database = `${label}_${process.pid}_${Date.now()}`;
  await withClient(intEnv('INT_ADMIN_URL'), (admin) =>
    admin.query(`CREATE DATABASE ${database}`),
  );
  const urls = {
    adminUrl: onDatabase(intEnv('INT_ADMIN_URL'), database),
    migrationUrl: onDatabase(intEnv('MIGRATION_DATABASE_URL'), database),
    appUrl: onDatabase(intEnv('DATABASE_URL'), database),
  };
  await ensureRoles(urls);
  return urls;
}

/** A database with two roles of its own, made by the roles script, for a test that spoils them. */
async function rolesOfTheirOwn(label: string) {
  const suffix = `${process.pid}_${Date.now()}`;
  const database = `${label}_${suffix}`;
  await withClient(intEnv('INT_ADMIN_URL'), (admin) =>
    admin.query(`CREATE DATABASE ${database}`),
  );
  const adminUrl = onDatabase(intEnv('INT_ADMIN_URL'), database);
  const migrator = `migrator_${suffix}`;
  const app = `app_${suffix}`;
  const urls = {
    adminUrl,
    migrationUrl: withLogin(adminUrl, { user: migrator, password: 'm-test' }),
    appUrl: withLogin(adminUrl, { user: app, password: 'a-test' }),
  };
  await ensureRoles(urls);
  return { urls, migrator, app, database };
}

/** Runs an npm script in the repo, with these variables added to the environment. */
function npmRun(
  script: string,
  env: NodeJS.ProcessEnv,
): Promise<{ code: number | null; output: string }> {
  const child = spawn(`npm run ${script}`, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    shell: true,
  });
  let output = '';
  const collect = (chunk: string) => {
    output += chunk;
  };
  child.stdout.setEncoding('utf8').on('data', collect);
  child.stderr.setEncoding('utf8').on('data', collect);
  return new Promise((resolve) =>
    child.once('close', (code: number | null) => resolve({ code, output })),
  );
}

describe('The two database roles', () => {
  it("refuse the app's role DROP TABLE and CREATE TABLE", async () => {
    await withClient(intEnv('DATABASE_URL'), async (app) => {
      for (const statement of [
        'DROP TABLE things',
        'CREATE TABLE intruders (id integer)',
      ]) {
        // Rolled back, so a DROP that wrongly succeeds leaves the table to the file's other tests.
        await app.query('BEGIN');
        try {
          expect(sqlStateOf(await rejectionOf(app.query(statement)))).toBe(
            '42501',
          );
        } finally {
          await app.query('ROLLBACK');
        }
      }
    });
  });

  it("let the app's role read and write rows in the tables the migrations create", async () => {
    const name = `rows-${process.pid}-${Date.now()}`;
    await withClient(intEnv('DATABASE_URL'), async (app) => {
      await app.query(
        "INSERT INTO things (name, stock, price_minor, currency) VALUES ($1, 1, 100000, 'VND')",
        [name],
      );
      await app.query('UPDATE things SET stock = 2 WHERE name = $1', [name]);
      const { rows } = await app.query(
        'SELECT stock FROM things WHERE name = $1',
        [name],
      );
      expect(rows).toEqual([{ stock: 2 }]);
      await app.query('DELETE FROM things WHERE name = $1', [name]);
    });
  });

  it('stop a migration that waits on a lock after 5 s, instead of letting it wait', async () => {
    const table = `lock_probe_${process.pid}_${Date.now()}`;
    const migrationUrl = intEnv('MIGRATION_DATABASE_URL');
    await withClient(migrationUrl, (migrator) =>
      migrator.query(`CREATE TABLE ${table} (id integer)`),
    );
    try {
      await withClient(intEnv('INT_ADMIN_URL'), async (admin) => {
        await admin.query('BEGIN');
        await admin.query(`LOCK TABLE ${table} IN ACCESS EXCLUSIVE MODE`);
        try {
          await withClient(migrationUrl, async (migrator) => {
            const started = Date.now();
            const outcome = await within(
              rejectionOf(
                migrator.query(`ALTER TABLE ${table} ADD COLUMN note text`),
              ),
              10_000,
            );
            expect(
              outcome === 'timed out' ? outcome : sqlStateOf(outcome),
            ).toBe('55P03');
            expect(Date.now() - started).toBeGreaterThanOrEqual(4_500);
          });
        } finally {
          await admin.query('ROLLBACK');
        }
      });
    } finally {
      await withClient(migrationUrl, (migrator) =>
        migrator.query(`DROP TABLE ${table}`),
      );
    }
  });

  it('migrate through npm run db:migrate, as the migration role', async () => {
    const urls = await freshDatabase('migrate_check');
    const result = await npmRun('db:migrate', {
      MIGRATION_DATABASE_URL: urls.migrationUrl,
    });
    // The output shows in the failure message.
    expect(result).toEqual(expect.objectContaining({ code: 0 }));
    const { rows } = await withClient(urls.adminUrl, (admin) =>
      admin.query(
        "SELECT tableowner FROM pg_tables WHERE schemaname = 'drizzle' AND tablename = '__drizzle_migrations'",
      ),
    );
    expect(rows).toEqual([{ tableowner: MIGRATOR.user }]);
  });

  it("aren't left so that the app's role can alter the tables: the script refuses to go on", async () => {
    const { urls, migrator, app } = await rolesOfTheirOwn('member_check');
    await withClient(urls.adminUrl, (admin) =>
      admin.query(`GRANT ${migrator} TO ${app}`),
    );
    await expect(ensureRoles(urls)).rejects.toThrow(
      `${app} is a member of ${migrator}`,
    );
  });

  it("aren't left with powers only a superuser could take back: the script refuses to go on", async () => {
    const { urls, app } = await rolesOfTheirOwn('power_check');
    await withClient(urls.adminUrl, (admin) =>
      admin.query(`ALTER ROLE ${app} CREATEDB`),
    );
    await expect(ensureRoles(urls)).rejects.toThrow(`${app} has CREATEDB`);
  });

  it("aren't left so that the app's role can create a table or a schema: the script takes back what it was granted", async () => {
    const { urls, app, database } = await rolesOfTheirOwn('create_check');
    await withClient(urls.adminUrl, async (admin) => {
      await admin.query(`GRANT ALL ON SCHEMA public TO ${app}`);
      await admin.query(`GRANT ALL ON DATABASE ${database} TO ${app}`);
    });
    await ensureRoles(urls);
    await withClient(urls.appUrl, async (client) => {
      for (const statement of [
        'CREATE TABLE intruders (id integer)',
        'CREATE SCHEMA intruders',
      ]) {
        expect(sqlStateOf(await rejectionOf(client.query(statement)))).toBe(
          '42501',
        );
      }
    });
  });

  it("aren't left so that the app's role can create a table or a schema through another role: the script refuses to go on", async () => {
    const { urls, app, database } = await rolesOfTheirOwn('inherited_check');
    const builder = `${app}_builder`;
    await withClient(urls.adminUrl, async (admin) => {
      await admin.query(`CREATE ROLE ${builder}`);
      await admin.query(`GRANT CREATE ON SCHEMA public TO ${builder}`);
      await admin.query(`GRANT CREATE ON DATABASE ${database} TO ${builder}`);
      await admin.query(`GRANT ${builder} TO ${app}`);
    });
    const refusal = String(await rejectionOf(ensureRoles(urls)));
    expect(refusal).toContain(`${app} can create tables in schema public`);
    expect(refusal).toContain(`${app} can create schemas in this database`);
  });

  it('are left as they were, passwords included, when the script refuses', async () => {
    const { urls, migrator, app } = await rolesOfTheirOwn('unchanged_check');
    await withClient(urls.adminUrl, (admin) =>
      admin.query(`ALTER ROLE ${app} CREATEDB`),
    );
    const newPasswords = {
      ...urls,
      migrationUrl: withLogin(urls.migrationUrl, {
        user: migrator,
        password: 'm-new',
      }),
      appUrl: withLogin(urls.appUrl, { user: app, password: 'a-new' }),
    };
    await expect(ensureRoles(newPasswords)).rejects.toThrow(
      `${app} has CREATEDB`,
    );
    // The passwords rolesOfTheirOwn() set still log in.
    for (const url of [urls.migrationUrl, urls.appUrl]) {
      expect(
        await rejectionOf(
          withClient(url, (client) => client.query('SELECT 1')),
        ),
      ).toBeUndefined();
    }
  });

  it('see the API boot without creating a table: only npm run db:migrate migrates', async () => {
    const urls = await freshDatabase('boot_check');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService(
          validateEnv({ ...process.env, DATABASE_URL: urls.appUrl }),
        ),
      )
      .compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    try {
      // The pool connects on its first query.
      await app.get<Database>(getDrizzleToken()).execute(sql`select 1`);
    } finally {
      await app.close();
    }
    const { rows } = await withClient(urls.adminUrl, (admin) =>
      admin.query(
        "SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema')",
      ),
    );
    expect(rows).toEqual([]);
  });
});

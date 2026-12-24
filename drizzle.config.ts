import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// `npm run db:generate` and `npm run db:migrate`. Locally the variables come from .env; anywhere else
// from the environment, which wins over the file.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) {
  throw new Error(
    'MIGRATION_DATABASE_URL is not set: migrations run as the migration role (see .env.example).',
  );
}

export default defineConfig({
  dialect: 'postgresql',
  // Each module's own tables, in its infra/ folder.
  schema: './src/modules/*/infra/tables.ts',
  out: './drizzle',
  casing: 'snake_case',
  dbCredentials: { url },
});

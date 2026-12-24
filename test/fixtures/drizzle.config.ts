import { defineConfig } from 'drizzle-kit';

// Generates the integration tests' migration from test/fixtures/schema.ts, as drizzle.config.ts does the app's.
export default defineConfig({
  dialect: 'postgresql',
  schema: './test/fixtures/schema.ts',
  out: './test/fixtures/migrations',
  casing: 'snake_case',
});

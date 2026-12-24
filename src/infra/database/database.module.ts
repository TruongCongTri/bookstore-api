import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Env } from '../../config/env';
import { Transactions } from './transactions';

/**
 * Postgres through Drizzle, as the app's role, injected with `@InjectDrizzle()`. The pool connects on
 * the first query. @nestjs/drizzle closes it in onApplicationShutdown: after the server has let the
 * requests in flight finish.
 */
@Global()
@Module({
  imports: [
    DrizzleModule.forRootAsync<typeof drizzle>({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        drizzle,
        connection: {
          connectionString: config.get('DATABASE_URL', { infer: true }),
          application_name: 'bookstore-api',
          // A pool that can't reach Postgres fails the query rather than waiting for ever.
          connectionTimeoutMillis: 5_000,
        },
        casing: 'snake_case',
      }),
    }),
  ],
  providers: [Transactions],
  exports: [Transactions],
})
export class DatabaseModule {}

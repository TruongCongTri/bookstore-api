import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ProblemFilter } from './common/problem.filter';
import { createValidationPipe } from './common/validation';
import { validateEnv } from './config/env';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './infra/database/database.module';
import { RedisModule } from './infra/redis/redis.module';
import { ObserveModule, observeOptions } from './observe';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
      // Tests set their whole environment in test/setup-env.ts and never read .env, which holds a
      // developer's own values and, once the project is linked, Observe's keys.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
    }),
    // Before the feature modules, so what they run at shutdown is still reported.
    ObserveModule.forRootAsync({
      inject: [ConfigService],
      useFactory: observeOptions,
    }),
    DatabaseModule,
    RedisModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Here, not in main.ts, so the tests' apps have them too.
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}

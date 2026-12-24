import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { validateEnv } from './config/env';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './infra/database/database.module';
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
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

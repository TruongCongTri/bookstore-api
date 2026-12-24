// The conversion below reads the types TypeScript records on Env, which need this whoever imports the file first.
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUrl,
  Max,
  Min,
  ValidateIf,
  validateSync,
} from 'class-validator';

const NODE_ENVS = ['development', 'test', 'production'] as const;

/** Outside production, the services docker-compose.yml runs. Production sets each of these itself. */
const LOCAL_DEFAULTS = { REDIS_URL: 'redis://localhost:6379' };

// Observe's keys come as a pair: once either is set, both must be.
const linksObserve = (env: Env): boolean =>
  Boolean(env.OBSERVE_APP_KEY || env.OBSERVE_APP_SECRET);

/**
 * The environment, checked once at startup. Read it through `ConfigService<Env, true>`, which serves
 * these values, converted.
 */
export class Env {
  @IsIn(NODE_ENVS)
  NODE_ENV: (typeof NODE_ENVS)[number] = 'development';

  /** 4000 locally, where the web's dev server has 3000. */
  @IsInt()
  @Min(1)
  @Max(65_535)
  // Typed by hand: the conversion goes by the written type, and an inferred one is recorded as Object.
  PORT: number = 4000;

  @IsUrl({
    protocols: ['postgres', 'postgresql'],
    require_protocol: true,
    require_tld: false,
    // Docker's service and container names, for one, may have underscores.
    allow_underscores: true,
  })
  DATABASE_URL: string;

  /** The Redis (Valkey). Outside production it defaults to docker-compose.yml's. */
  @IsUrl({
    protocols: ['redis', 'rediss'],
    require_protocol: true,
    require_tld: false,
    allow_underscores: true,
  })
  REDIS_URL: string;

  /**
   * How long /health/ready answers 503 after SIGTERM before the server stops taking connections, so the
   * load balancer stops sending requests first. Requests in flight then finish.
   */
  @IsInt()
  @Min(0)
  @Max(60_000)
  SHUTDOWN_GRACE_MS: number = 5_000;

  /** Written to .env by `npx @nestjs/observe link`. Observe stays off until both keys are set. */
  @ValidateIf(linksObserve)
  @IsString()
  @IsNotEmpty()
  OBSERVE_APP_KEY?: string;

  @ValidateIf(linksObserve)
  @IsString()
  @IsNotEmpty()
  OBSERVE_APP_SECRET?: string;
}

/**
 * `ConfigModule`'s `validate`: returns only the variables above, converted, or stops the boot with an
 * error naming each bad one. The error never quotes a value, which could be a secret.
 */
export function validateEnv(config: Record<string, unknown>): Env {
  const withDefaults =
    config.NODE_ENV === 'production'
      ? config
      : { ...LOCAL_DEFAULTS, ...config };
  const env = plainToInstance(Env, withDefaults, {
    enableImplicitConversion: true,
  });
  // whitelist drops the variables Env doesn't declare.
  const errors = validateSync(env, { whitelist: true });
  if (errors.length > 0) {
    const problems = errors.flatMap((error) =>
      Object.values(error.constraints ?? {}),
    );
    throw new Error(`Invalid environment: ${problems.join('; ')}`);
  }
  return env;
}

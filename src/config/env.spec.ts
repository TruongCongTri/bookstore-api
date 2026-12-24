import { validateEnv } from './env';

const DATABASE_URL = 'postgres://bookstore:bookstore@localhost:5433/bookstore';

describe('The environment check', () => {
  it('serves PORT as a number, and 4000 when it is unset', () => {
    expect(validateEnv({ DATABASE_URL, PORT: '4100' }).PORT).toBe(4100);
    expect(validateEnv({ DATABASE_URL }).PORT).toBe(4000);
  });

  it('drops the variables it does not declare', () => {
    expect(validateEnv({ DATABASE_URL, PATH: '/usr/bin' })).not.toHaveProperty(
      'PATH',
    );
  });

  it.each(['abc', '0', '65536', '4000.5'])(
    'refuses PORT=%s, naming PORT',
    (PORT) => {
      expect(() => validateEnv({ DATABASE_URL, PORT })).toThrow(/\bPORT\b/);
    },
  );

  it('refuses one Observe key without the other, naming the missing one', () => {
    expect(() => validateEnv({ DATABASE_URL, OBSERVE_APP_KEY: 'key' })).toThrow(
      /OBSERVE_APP_SECRET/,
    );
    expect(() =>
      validateEnv({ DATABASE_URL, OBSERVE_APP_SECRET: 'secret' }),
    ).toThrow(/OBSERVE_APP_KEY/);
  });

  it('accepts a DATABASE_URL whose host has an underscore', () => {
    const url = 'postgres://bookstore:bookstore@bookstore_db:5432/bookstore';
    expect(validateEnv({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it("defaults REDIS_URL to docker-compose.yml's Valkey, but requires it in production", () => {
    expect(validateEnv({ DATABASE_URL }).REDIS_URL).toBe(
      'redis://localhost:6379',
    );
    expect(() => validateEnv({ DATABASE_URL, NODE_ENV: 'production' })).toThrow(
      /\bREDIS_URL\b/,
    );
  });

  it('refuses a REDIS_URL that is not a Redis URL, naming REDIS_URL', () => {
    expect(() =>
      validateEnv({ DATABASE_URL, REDIS_URL: 'http://localhost:6379' }),
    ).toThrow(/\bREDIS_URL\b/);
  });

  it('serves SHUTDOWN_GRACE_MS as a number, and 5000 when it is unset', () => {
    expect(
      validateEnv({ DATABASE_URL, SHUTDOWN_GRACE_MS: '1000' })
        .SHUTDOWN_GRACE_MS,
    ).toBe(1000);
    expect(validateEnv({ DATABASE_URL }).SHUTDOWN_GRACE_MS).toBe(5000);
  });
});

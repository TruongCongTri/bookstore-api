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
});

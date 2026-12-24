import { getDrizzleToken } from '@nestjs/drizzle';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq, like, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../src/infra/database/database';
import { Transactions } from '../src/infra/database/transactions';
import { createTestApp } from './create-test-app';
import { things } from './fixtures/schema';
import { rejectionOf, signal, sqlStateOf } from './int/support';

/** A statement that fails as Postgres does with this SQLSTATE: 40P01 for a deadlock's victim, 40001 for a serialization failure. */
const failWith = (sqlState: string) =>
  sql.raw(
    `DO $$ BEGIN RAISE EXCEPTION 'a test''s failure' USING ERRCODE = '${sqlState}'; END $$`,
  );

/** Names unique to one test: the test files run side by side on one database. */
function namesFor(label: string) {
  const prefix = `tx-${label}-${process.pid}-${Date.now()}-`;
  return { prefix, name: (suffix: string) => prefix + suffix };
}

const thing = (name: string) => ({
  name,
  stock: 1,
  priceMinor: 100_000,
  currency: 'VND',
});

describe('The transaction helper', () => {
  let app: NestExpressApplication;
  let transactions: Transactions;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    transactions = app.get(Transactions);
    db = app.get<Database>(getDrizzleToken());
  });

  afterAll(async () => {
    await app.close();
  });

  async function namesStartingWith(prefix: string): Promise<string[]> {
    const rows = await db
      .select({ name: things.name })
      .from(things)
      .where(like(things.name, `${prefix}%`))
      .orderBy(things.name);
    return rows.map((row) => row.name);
  }

  it.each(['40P01', '40001'])(
    'reruns the whole transaction on %s, at most 3 times, then lets the error surface',
    async (sqlState) => {
      const { prefix, name } = namesFor(sqlState);
      let runs = 0;
      const error = await rejectionOf(
        transactions.run(async (tx) => {
          runs += 1;
          await tx.insert(things).values(thing(name(`run-${runs}`)));
          await tx.execute(failWith(sqlState));
        }),
      );
      expect(sqlStateOf(error)).toBe(sqlState);
      expect(runs).toBe(4);
      // Every run rolled back what it wrote.
      expect(await namesStartingWith(prefix)).toEqual([]);
    },
  );

  it('keeps only what the run that commits wrote', async () => {
    const { prefix, name } = namesFor('rerun');
    let runs = 0;
    const result = await transactions.run(async (tx) => {
      runs += 1;
      await tx.insert(things).values(thing(name(`run-${runs}`)));
      if (runs === 1) {
        await tx.execute(failWith('40P01'));
      }
      return runs;
    });
    expect(result).toBe(2);
    expect(await namesStartingWith(prefix)).toEqual([name('run-2')]);
  });

  it('lets any other error surface at once, with no rerun', async () => {
    let runs = 0;
    const error = await rejectionOf(
      transactions.run(async (tx) => {
        runs += 1;
        await tx.execute(failWith('23505'));
      }),
    );
    expect(sqlStateOf(error)).toBe('23505');
    expect(runs).toBe(1);
  });

  it('commits both sides of a real deadlock, rerunning the one Postgres stopped', async () => {
    const { name } = namesFor('deadlock');
    const [first, second] = [name('first'), name('second')];
    await db.insert(things).values([thing(first), thing(second)]);
    const setStock = (tx: Transaction, row: string, stock: number) =>
      tx.update(things).set({ stock }).where(eq(things.name, row));
    // Each transaction locks one row, then waits until the other has locked the other row, so each then
    // waits for the other's lock. A rerun finds the signals fired and goes straight through.
    const firstLocked = signal();
    const secondLocked = signal();
    let runs = 0;
    const both = Promise.all([
      transactions.run(async (tx) => {
        runs += 1;
        await setStock(tx, first, 2);
        firstLocked.fire();
        await secondLocked.fired;
        await setStock(tx, second, 2);
      }),
      transactions.run(async (tx) => {
        runs += 1;
        await setStock(tx, second, 3);
        secondLocked.fire();
        await firstLocked.fired;
        await setStock(tx, first, 3);
      }),
    ]);
    expect(await rejectionOf(both)).toBeUndefined();
    expect(runs).toBe(3);
  });
});

import { Body, Controller, Get, Injectable, Post, Query } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { Database } from '../src/infra/database/database';
import { Transactions } from '../src/infra/database/transactions';
import { createTestApp } from './create-test-app';
import { things } from './fixtures/schema';
import { captureOutput } from './int/support';

/** A use case that writes, as the modules' will: through the transaction helper. */
@Injectable()
class AddThing {
  constructor(private readonly transactions: Transactions) {}

  run(name: string, stock: number): Promise<{ id: string }[]> {
    return this.transactions.run((tx) =>
      tx
        .insert(things)
        .values({ name, stock, priceMinor: 100_000, currency: 'VND' })
        .returning({ id: things.id }),
    );
  }
}

@Controller('test/things')
class ThingsController {
  constructor(
    private readonly addThing: AddThing,
    @InjectDrizzle() private readonly db: Database,
  ) {}

  @Post()
  async add(@Body() body: { name: string; stock: number }) {
    const [added] = await this.addThing.run(body.name, body.stock);
    return added;
  }

  /** Fails with 22P02, and Postgres's message quotes the value it couldn't read as a number. */
  @Get('as-number')
  async asNumber(@Query('value') value: string): Promise<object> {
    await this.db.execute(sql`select ${value}::integer`);
    return {};
  }
}

const CONFLICT = {
  type: 'about:blank',
  title: 'Conflict',
  status: 409,
  code: 'conflict',
};

// What Postgres says about the violation stays in the logs.
const DRIVER_DETAILS =
  /_unique|_not_negative|duplicate key|violates|Failed query/;

describe('Constraint violations', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({
      controllers: [ThingsController],
      providers: [AddThing],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const add = (name: string, stock: number) =>
    request(app.getHttpServer()).post('/test/things').send({ name, stock });

  it('answer 409 problem+json when a write breaks a unique constraint', async () => {
    const name = `unique-${process.pid}-${Date.now()}`;
    await add(name, 1).expect(201);
    const response = await add(name, 1);
    expect(response.status).toBe(409);
    expect(response.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(response.body).toMatchObject(CONFLICT);
    expect(JSON.stringify(response.body)).not.toMatch(DRIVER_DETAILS);
  });

  it('answer 409 problem+json when a write breaks a check constraint', async () => {
    const response = await add(`check-${process.pid}-${Date.now()}`, -1);
    expect(response.status).toBe(409);
    expect(response.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(response.body).toMatchObject(CONFLICT);
    expect(JSON.stringify(response.body)).not.toMatch(DRIVER_DETAILS);
  });

  it("leave any other database error a 500, logged with its SQLSTATE but never the query's values", async () => {
    const { result: response, output } = await captureOutput(() =>
      request(app.getHttpServer())
        .get('/test/things/as-number')
        .query({ value: 'kept-out-of-logs' }),
    );
    expect(response.status).toBe(500);
    expect(JSON.stringify(response.body)).not.toContain('kept-out-of-logs');
    expect(output).toContain('22P02');
    expect(output).not.toContain('kept-out-of-logs');
  });
});

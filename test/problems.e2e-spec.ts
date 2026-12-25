import {
  BadGatewayException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Post,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { DrizzleQueryError } from 'drizzle-orm';
import { DatabaseError } from 'pg';
import request from 'supertest';
import { createTestApp } from './create-test-app';
import { captureOutput } from './int/support';
import { isRecord, logLines } from './support';

class LineDto {
  @IsInt()
  @Min(1)
  bookId: number;

  @IsInt()
  @Min(1)
  quantity: number;
}

class OrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LineDto)
  lines: LineDto[];

  @IsOptional()
  @IsString()
  note?: string;
}

/** A failed query as Drizzle throws it: Postgres's error, wrapped with the query and its parameters. */
function queryError(sqlState: string): DrizzleQueryError {
  const cause = new DatabaseError(
    'duplicate key value violates unique constraint "things_name_unique"',
    0,
    'error',
  );
  cause.code = sqlState;
  cause.table = 'things';
  cause.constraint = 'things_name_unique';
  return new DrizzleQueryError(
    'insert into "things" ("name") values ($1)',
    ['kept-out-of-answers'],
    cause,
  );
}

@Controller('test/problems')
class ProblemsController {
  @Get('unexpected')
  unexpected(): never {
    throw new Error('kept-out-of-answers');
  }

  @Get('out-of-stock')
  outOfStock(): never {
    throw new ConflictException('This edition is out of stock', {
      errorCode: 'out_of_stock',
    });
  }

  @Get('missing')
  missing(): never {
    throw new NotFoundException();
  }

  @Get('provider-down')
  providerDown(): never {
    throw new BadGatewayException('The provider answered kept-out-of-answers', {
      errorCode: 'provider_unavailable',
    });
  }

  @Get('unique-violation')
  uniqueViolation(): never {
    throw queryError('23505');
  }

  @Get('failed-query')
  failedQuery(): never {
    throw queryError('22P02');
  }

  // A body that isn't a DTO, as a webhook's may be: nothing checks its fields.
  @Post('raw')
  raw(@Body() body: Record<string, unknown>): { keys: string[] } {
    return { keys: Object.keys(body) };
  }

  @Post('orders')
  order(@Body() body: OrderDto): { order: boolean; lines: boolean } {
    return {
      order: body instanceof OrderDto,
      lines: body.lines.every((line) => line instanceof LineDto),
    };
  }
}

const UUID_V7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const PROBLEM_JSON = /^application\/problem\+json/;

/** The fields a problem's errors name, in order. */
function fieldsOf(body: unknown): unknown[] {
  return isRecord(body) && Array.isArray(body.errors)
    ? body.errors.map((error) => (isRecord(error) ? error.field : undefined))
    : [];
}

describe('Problem documents', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [ProblemsController] });
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string, requestId?: string) => {
    const call = request(app.getHttpServer()).get(path);
    return requestId === undefined ? call : call.set('X-Request-Id', requestId);
  };
  const order = (body: string | object) =>
    request(app.getHttpServer())
      .post('/test/problems/orders')
      .set('Content-Type', 'application/json')
      .send(body);

  it('answer an unexpected error 500 with a generic problem and the request id, and log the error with its stack', async () => {
    const { result: response, output } = await captureOutput(() =>
      get('/test/problems/unexpected', 'unexpected-1'),
    );
    expect(response.status).toBe(500);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Internal Server Error',
      status: 500,
      code: 'internal_server_error',
      requestId: 'unexpected-1',
    });
    const errors = JSON.stringify(
      logLines(output).json.filter((line) => line.level === 'error'),
    );
    expect(errors).toContain('kept-out-of-answers');
    // A frame of the stack: where the error was thrown.
    expect(errors).toContain('problems.e2e-spec');
  });

  it("give an HttpException's errorCode as the code, and its message as the detail", async () => {
    const response = await get('/test/problems/out-of-stock', 'stock-1');
    expect(response.status).toBe(409);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      code: 'out_of_stock',
      detail: 'This edition is out of stock',
      requestId: 'stock-1',
    });
  });

  it('name the status in snake case when the exception has no errorCode, with the id the API gave the request', async () => {
    const response = await get('/test/problems/missing');
    expect(response.status).toBe(404);
    const requestId: unknown = response.headers['x-request-id'];
    expect(requestId).toEqual(expect.stringMatching(UUID_V7));
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      code: 'not_found',
      requestId,
    });
  });

  it('answer a 5xx HttpException with its code but without its message, which goes to the log', async () => {
    const { result: response, output } = await captureOutput(() =>
      get('/test/problems/provider-down', 'provider-1'),
    );
    expect(response.status).toBe(502);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Bad Gateway',
      status: 502,
      code: 'provider_unavailable',
      requestId: 'provider-1',
    });
    expect(output).toContain('kept-out-of-answers');
  });

  it("answer an unknown path 404 problem+json with the caller's X-Request-Id", async () => {
    const response = await get('/v1/nope', 'nope-1');
    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toMatchObject({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
      code: 'not_found',
      requestId: 'nope-1',
    });
  });

  it('answer a unique violation 409 conflict, with the request id', async () => {
    const response = await get('/test/problems/unique-violation', 'conflict-1');
    expect(response.status).toBe(409);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      code: 'conflict',
      requestId: 'conflict-1',
    });
  });

  it("answer any other database error 500 with a generic problem, logging its SQLSTATE but never the query's values", async () => {
    const { result: response, output } = await captureOutput(() =>
      get('/test/problems/failed-query', 'query-1'),
    );
    expect(response.status).toBe(500);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Internal Server Error',
      status: 500,
      code: 'internal_server_error',
      requestId: 'query-1',
    });
    expect(output).toContain('22P02');
    expect(output).not.toContain('kept-out-of-answers');
  });

  it('answer a body that is not JSON 400 problem+json', async () => {
    const response = await order('{"lines": [');
    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toMatchObject({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      code: 'bad_request',
      requestId: expect.any(String),
    });
  });

  it('answer 400 naming each field that breaks its rule, nested ones by their path', async () => {
    const response = await order({
      lines: [
        { bookId: 1, quantity: 0 },
        { bookId: 'x', quantity: 1 },
      ],
    });
    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toMatchObject({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      code: 'validation_failed',
      requestId: expect.any(String),
      errors: [
        { field: 'lines[0].quantity', message: expect.any(String) },
        { field: 'lines[1].bookId', message: expect.any(String) },
      ],
    });
  });

  it('answer 400 naming each field the DTO does not declare, at any depth', async () => {
    const response = await order({
      lines: [{ bookId: 1, quantity: 1, price: 5 }],
      coupon: 'x',
    });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'validation_failed' });
    expect(fieldsOf(response.body)).toHaveLength(2);
    expect(new Set(fieldsOf(response.body))).toEqual(
      new Set(['coupon', 'lines[0].price']),
    );
  });

  it('answer 400 naming each field named like a member of Object.prototype, at any depth', async () => {
    const response = await order(
      '{"lines":[{"bookId":1,"quantity":1,"toString":"x"}],"valueOf":1,"__proto__":{"admin":true}}',
    );
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'validation_failed' });
    expect(fieldsOf(response.body)).toHaveLength(3);
    expect(new Set(fieldsOf(response.body))).toEqual(
      new Set(['lines[0].toString', 'valueOf', '__proto__']),
    );
  });

  it('leave a body that is not a DTO as it came, whatever its fields are named', async () => {
    const response = await request(app.getHttpServer())
      .post('/test/problems/raw')
      .set('Content-Type', 'application/json')
      .send('{"valueOf":1,"constructor":2}');
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ keys: ['valueOf', 'constructor'] });
  });

  it('hand the handler its DTO, converted', async () => {
    const response = await order({
      lines: [{ bookId: 1, quantity: 2 }],
      note: 'gift',
    });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ order: true, lines: true });
  });
});

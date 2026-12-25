import { Body, NotFoundException, Param, Patch, Res } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { IsString, Length } from 'class-validator';
import { and, eq, sql } from 'drizzle-orm';
import type { Response } from 'express';
import request from 'supertest';
import {
  etagOf,
  IfMatchVersion,
  StaleVersionException,
} from '../src/common/if-match';
import { UuidParamDto } from '../src/common/params.dto';
import { AdminController } from '../src/common/route-groups';
import type { Database } from '../src/infra/database/database';
import { createTestApp } from './create-test-app';
import { things } from './fixtures/schema';
import { intEnv, withClient } from './int/support';

class RenameThingDto {
  @IsString()
  @Length(1, 100)
  name: string;
}

/** An admin edit as a module's will be: one conditional UPDATE, on the version the caller read. */
@AdminController('test-things')
class ThingsAdminController {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  @Patch(':id')
  async rename(
    @Param() { id }: UuidParamDto,
    @IfMatchVersion() version: number,
    @Body() body: RenameThingDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ data: { id: string; name: string; version: number } }> {
    const [renamed] = await this.db
      .update(things)
      .set({ name: body.name, version: sql`${things.version} + 1` })
      .where(and(eq(things.id, id), eq(things.version, version)))
      .returning({ id: things.id, name: things.name, version: things.version });
    if (renamed === undefined) {
      const [current] = await this.db
        .select({ id: things.id })
        .from(things)
        .where(eq(things.id, id));
      throw current === undefined
        ? new NotFoundException()
        : new StaleVersionException();
    }
    response.setHeader('ETag', etagOf(renamed.version));
    return { data: renamed };
  }
}

let added = 0;

/** A new thing, at version 1, written as the app's role; its id and name. */
async function addThing(): Promise<{ id: string; name: string }> {
  added += 1;
  const name = `thing-${added}`;
  const id = await withClient(intEnv('DATABASE_URL'), async (client) => {
    const result = await client.query<{ id: string }>(
      `insert into things (name, stock, price_minor, currency) values ($1, 1, 100000, 'VND') returning id`,
      [name],
    );
    return result.rows[0].id;
  });
  return { id, name };
}

function thingOf(id: string): Promise<unknown> {
  return withClient(intEnv('DATABASE_URL'), async (client) => {
    const result = await client.query(
      'select name, version from things where id = $1',
      [id],
    );
    return result.rows[0];
  });
}

const PROBLEM_JSON = /^application\/problem\+json/;

describe('An admin edit with If-Match', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [ThingsAdminController] });
  });

  afterAll(async () => {
    await app.close();
  });

  const rename = (id: string, name: string, ifMatch?: string) => {
    const call = request(app.getHttpServer())
      .patch(`/v1/admin/test-things/${id}`)
      .send({ name });
    return ifMatch === undefined ? call : call.set('If-Match', ifMatch);
  };

  it.each([
    ['is missing', undefined],
    ['is *', '*'],
  ])(
    'answers 428 problem+json, changing nothing, when If-Match %s',
    async (_case, ifMatch) => {
      const thing = await addThing();
      const response = await rename(thing.id, 'renamed', ifMatch);
      expect(response.status).toBe(428);
      expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
      expect(response.body).toMatchObject({
        type: 'about:blank',
        title: 'Precondition Required',
        status: 428,
        code: 'precondition_required',
        requestId: expect.any(String),
      });
      expect(await thingOf(thing.id)).toEqual({ name: thing.name, version: 1 });
    },
  );

  it.each([
    ['a later version', '"2"'],
    ['the current version as a weak ETag', 'W/"1"'],
    ['a version without quotes', '1'],
    ['no version', '"abc"'],
  ])(
    'answers 412 problem+json, changing nothing, when If-Match names %s',
    async (_case, ifMatch) => {
      const thing = await addThing();
      const response = await rename(thing.id, 'renamed', ifMatch);
      expect(response.status).toBe(412);
      expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
      expect(response.body).toMatchObject({
        type: 'about:blank',
        title: 'Precondition Failed',
        status: 412,
        code: 'precondition_failed',
        requestId: expect.any(String),
      });
      expect(await thingOf(thing.id)).toEqual({ name: thing.name, version: 1 });
    },
  );

  it('applies the edit with the current version, answers the new one as the ETag, and makes the old one stale', async () => {
    const thing = await addThing();
    const newName = `${thing.name}-renamed`;
    const response = await rename(thing.id, newName, '"1"');
    expect(response.status).toBe(200);
    expect(response.headers.etag).toBe('"2"');
    expect(response.body).toEqual({
      data: { id: thing.id, name: newName, version: 2 },
    });
    expect(await thingOf(thing.id)).toEqual({ name: newName, version: 2 });
    expect((await rename(thing.id, 'again', '"1"')).status).toBe(412);
  });

  it('answers 409 problem+json with the request id when the new name is taken', async () => {
    const taken = await addThing();
    const thing = await addThing();
    const response = await rename(thing.id, taken.name, '"1"').set(
      'X-Request-Id',
      'rename-1',
    );
    expect(response.status).toBe(409);
    expect(response.headers['content-type']).toMatch(PROBLEM_JSON);
    expect(response.body).toEqual({
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      code: 'conflict',
      requestId: 'rename-1',
    });
  });
});

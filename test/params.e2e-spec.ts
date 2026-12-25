import { Get, Param } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { IdParamDto, UuidParamDto } from '../src/common/params.dto';
import { AdminController, StoreController } from '../src/common/route-groups';
import { createTestApp } from './create-test-app';
import { isRecord } from './support';

@StoreController('test-items')
class ItemsController {
  @Get(':id')
  get(@Param() { id }: IdParamDto): { data: { id: number } } {
    return { data: { id } };
  }
}

@AdminController('test-rows')
class RowsController {
  @Get(':id')
  get(@Param() { id }: UuidParamDto): { data: { id: string } } {
    return { data: { id } };
  }
}

const ROW_ID = '0190a8c0-1234-7abc-8def-0123456789ab';

describe('A path parameter taken as a DTO', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({
      controllers: [ItemsController, RowsController],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(path);

  /** The errors of the 400 problem that `path` answers. */
  async function errorsAt(path: string): Promise<unknown> {
    const response = await get(path);
    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(response.body).toMatchObject({
      status: 400,
      code: 'validation_failed',
    });
    const body: unknown = response.body;
    return isRecord(body) ? body.errors : undefined;
  }

  const namingId = [{ field: 'id', message: expect.any(String) }];

  it('hands the handler a public id as a number', async () => {
    const response = await get('/v1/store/test-items/7');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { id: 7 } });
  });

  it("takes the largest id Postgres's integer holds", async () => {
    const response = await get('/v1/store/test-items/2147483647');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { id: 2147483647 } });
  });

  it.each(['abc', '0', '-3', '1.5', '0x10', '1e1', '%2010', '2147483648'])(
    'answers 400 naming id for the id %p',
    async (id) => {
      expect(await errorsAt(`/v1/store/test-items/${id}`)).toEqual(namingId);
    },
  );

  it('hands the handler a UUID', async () => {
    const response = await get(`/v1/admin/test-rows/${ROW_ID}`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { id: ROW_ID } });
  });

  it.each(['not-a-uuid', '7', ROW_ID.slice(0, -1)])(
    'answers 400 naming id for the UUID %p',
    async (id) => {
      expect(await errorsAt(`/v1/admin/test-rows/${id}`)).toEqual(namingId);
    },
  );
});

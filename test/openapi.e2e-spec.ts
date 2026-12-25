import { Get, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PageQueryDto } from '../src/common/page.dto';
import { StoreController } from '../src/common/route-groups';
import { validateEnv } from '../src/config/env';
import { createTestApp } from './create-test-app';
import { isRecord } from './support';

@StoreController('test-documented')
class DocumentedController {
  @Get()
  list(): { data: string[] } {
    return { data: [] };
  }
}

@StoreController('test-paged')
class PagedController {
  @Get()
  list(@Query() query: PageQueryDto): {
    data: string[];
    meta: { nextCursor: null; limit: number };
  } {
    return { data: [], meta: { nextCursor: null, limit: query.limit } };
  }
}

describe('The OpenAPI document outside production', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [DocumentedController] });
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('is browsable at /docs', async () => {
    const response = await get('/docs');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/^text\/html/);
    expect(response.text).toContain('swagger-ui');
  });

  it('is served at /docs-json as OpenAPI 3.0, with the /v1 routes but neither the health checks nor the sample route', async () => {
    const response = await get('/docs-json');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      openapi: '3.0.0',
      paths: { '/v1/store/test-documented': { get: expect.any(Object) } },
    });
    const body: unknown = response.body;
    const paths =
      isRecord(body) && isRecord(body.paths) ? Object.keys(body.paths) : [];
    expect(paths).not.toContain('/health/live');
    expect(paths).not.toContain('/health/ready');
    expect(paths).not.toContain('/');
  });

  it('gives every operation the problem document as its error answer, and holds the shared schemas', async () => {
    const response = await get('/docs-json');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      paths: {
        '/v1/store/test-documented': {
          get: {
            responses: {
              default: {
                content: {
                  'application/problem+json': {
                    schema: { $ref: '#/components/schemas/ProblemDto' },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          ProblemDto: expect.any(Object),
          FieldErrorDto: expect.any(Object),
          PageMetaDto: expect.any(Object),
        },
      },
    });
  });
});

describe("The OpenAPI document's numbers", () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({ controllers: [PagedController] });
  });

  afterAll(async () => {
    await app.close();
  });

  it("types the problem's status, a page's limit and a list's limit parameter as integers", async () => {
    const response = await request(app.getHttpServer()).get('/docs-json');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      paths: {
        '/v1/store/test-paged': {
          get: {
            parameters: expect.arrayContaining([
              expect.objectContaining({
                name: 'limit',
                in: 'query',
                schema: expect.objectContaining({ type: 'integer' }),
              }),
            ]),
          },
        },
      },
      components: {
        schemas: {
          ProblemDto: { properties: { status: { type: 'integer' } } },
          PageMetaDto: { properties: { limit: { type: 'integer' } } },
        },
      },
    });
  });
});

describe('The OpenAPI document in production', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    // Validated as the tests run, then switched: production has no local REDIS_URL to default to.
    const env = validateEnv(process.env);
    env.NODE_ENV = 'production';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(env))
      .compile();
    app = configureApp(
      moduleRef.createNestApplication<NestExpressApplication>(),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(['/docs', '/docs-json'])('is not served at %s', async (path) => {
    const response = await request(app.getHttpServer()).get(path);
    expect(response.status).toBe(404);
  });
});

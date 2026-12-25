import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  AdminController,
  StoreController,
  WebhookController,
} from '../src/common/route-groups';
import { createTestApp } from './create-test-app';

@StoreController('test-shelves')
class StoreShelvesController {
  @Get()
  list(): { group: string } {
    return { group: 'store' };
  }
}

@AdminController('test-shelves')
class AdminShelvesController {
  @Get()
  list(): { group: string } {
    return { group: 'admin' };
  }
}

@WebhookController('test-provider')
class ProviderWebhookController {
  @Post()
  @HttpCode(200)
  receive(): { group: string } {
    return { group: 'webhooks' };
  }
}

@Controller('test/ungrouped')
class UngroupedController {
  @Get()
  get(): { group: null } {
    return { group: null };
  }
}

describe('The route groups', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({
      controllers: [
        StoreShelvesController,
        AdminShelvesController,
        ProviderWebhookController,
        UngroupedController,
      ],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => request(app.getHttpServer());

  it('serve the store, admin and webhooks groups under /v1', async () => {
    const store = await server().get('/v1/store/test-shelves');
    expect(store.status).toBe(200);
    expect(store.body).toEqual({ group: 'store' });
    const admin = await server().get('/v1/admin/test-shelves');
    expect(admin.status).toBe(200);
    expect(admin.body).toEqual({ group: 'admin' });
    const webhook = await server().post('/v1/webhooks/test-provider');
    expect(webhook.status).toBe(200);
    expect(webhook.body).toEqual({ group: 'webhooks' });
  });

  it.each([
    '/store/test-shelves',
    '/admin/test-shelves',
    '/webhooks/test-provider',
    '/v2/store/test-shelves',
    '/test-shelves',
  ])('serve no group route at %s', async (path) => {
    const response = await server().get(path);
    expect(response.status).toBe(404);
  });

  it('leave a controller outside the groups at its own path, as are the health checks', async () => {
    expect((await server().get('/test/ungrouped')).status).toBe(200);
    expect((await server().get('/v1/test/ungrouped')).status).toBe(404);
    expect((await server().get('/health/live')).status).toBe(200);
  });
});

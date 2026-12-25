import { applyDecorators, Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

/**
 * A controller in one of the API's route groups: its routes are under /v1/<group>/<path>, and the OpenAPI document
 * lists them under the group's tag. Step 4.3 adds each group's guards and rate limit here, so that every controller of
 * the group gets them. A controller outside the groups, such as the health checks, keeps its own path, with no version.
 */
function grouped(group: string, path: string): ClassDecorator {
  return applyDecorators(
    Controller({ path: `${group}/${path}`, version: '1' }),
    ApiTags(group),
  );
}

/** The storefront's routes, under /v1/store. */
export function StoreController(path: string): ClassDecorator {
  return grouped('store', path);
}

/** The staff's routes, under /v1/admin. */
export function AdminController(path: string): ClassDecorator {
  return grouped('admin', path);
}

/** The payment providers' routes, under /v1/webhooks, where the signature is the authentication. */
export function WebhookController(path: string): ClassDecorator {
  return grouped('webhooks', path);
}

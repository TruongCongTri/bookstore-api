import { Controller } from '@nestjs/common';

// Stand-in for the red run: no group, no version.
export function StoreController(path: string): ClassDecorator {
  return Controller(path);
}

export function AdminController(path: string): ClassDecorator {
  return Controller(path);
}

export function WebhookController(path: string): ClassDecorator {
  return Controller(path);
}

import type { Type } from '@nestjs/common';

// Stand-in for the red run: decorators that do nothing.
export function IdList(): PropertyDecorator {
  return () => undefined;
}

export function ListFilter(_type: () => Type<object>): PropertyDecorator {
  return () => undefined;
}

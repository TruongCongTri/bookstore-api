import {
  createParamDecorator,
  PreconditionFailedException,
} from '@nestjs/common';

// Stand-in for the red run: every edit expects version 0.
export const IfMatchVersion = createParamDecorator((): number => 0);

export function etagOf(version: number): string {
  return String(version);
}

export class StaleVersionException extends PreconditionFailedException {}

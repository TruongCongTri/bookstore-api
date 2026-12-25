import {
  createParamDecorator,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  PreconditionFailedException,
} from '@nestjs/common';
import type { Request } from 'express';

/** One strong ETag of ours: a version in quotes, such as `"3"`. */
const VERSION_TAG = /^"([1-9]\d{0,9})"$/;

/** The `version` column is an `integer`. */
const MAX_VERSION = 2_147_483_647;

/** 412: the row has changed since the caller read it. */
export class StaleVersionException extends PreconditionFailedException {
  constructor() {
    super('The item has changed since you read it: read it again');
  }
}

function versionIn(header: string | undefined): number {
  const value = header?.trim() ?? '';
  // `*` matches any version, so it can't catch a change made since the caller read the item.
  if (value === '' || value === '*') {
    throw new HttpException(
      'Send If-Match with the ETag of the version you read',
      HttpStatus.PRECONDITION_REQUIRED,
    );
  }
  const version = Number(VERSION_TAG.exec(value)?.[1]);
  // A weak ETag, a list, or anything else that isn't one of ours never matches.
  if (!Number.isInteger(version) || version > MAX_VERSION) {
    throw new StaleVersionException();
  }
  return version;
}

/**
 * The version an admin edit expects, from its `If-Match` header: `"3"` is 3. The edit then changes the row only at that
 * version, in one statement (`UPDATE … WHERE id = … AND version = … RETURNING`), throws `StaleVersionException` when it
 * changed nothing, and answers the new version as its `ETag` (`etagOf`). Without If-Match, or with `*`, the edit is a
 * 428; with a value that isn't one of our ETags, a 412.
 */
export const IfMatchVersion = createParamDecorator(
  (_data: unknown, context: ExecutionContext): number =>
    versionIn(context.switchToHttp().getRequest<Request>().headers['if-match']),
);

/** The ETag of a row at `version`, which an admin edit's `If-Match` sends back. */
export function etagOf(version: number): string {
  return `"${version}"`;
}

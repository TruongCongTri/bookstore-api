import { applyDecorators, type Type as Class } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { parse } from 'node:querystring';

/** `filter[name]`: one of a list's filters. */
const FILTER_KEY = /^filter\[([^[\]]+)\]$/;

/** An object without a prototype, like the one parse() returns, so that a key such as __proto__ is only a key. */
function emptyRecord(): Record<string, unknown> {
  return Object.create(null);
}

/**
 * The app's query parser, Express's `query parser` setting, and the one place that reads `filter[…]`. Express's own
 * parser (`node:querystring`) leaves `filter[ids]` a key of its own; this one also puts each `filter[name]` into one
 * `filter` object, as `filter.name`, which a list's query DTO validates as a whole (`@ListFilter`). Everything else
 * stays as Express reads it, and a query that has `filter` itself stays as it is: the DTO refuses it.
 */
export function parseQuery(
  query: string | null | undefined,
): Record<string, unknown> {
  const parsed = parse(query ?? '');
  if (Object.hasOwn(parsed, 'filter')) {
    return parsed;
  }
  const result = emptyRecord();
  let filter: Record<string, unknown> | undefined;
  for (const [key, value] of Object.entries(parsed)) {
    const name = FILTER_KEY.exec(key)?.[1];
    if (name === undefined) {
      result[key] = value;
    } else {
      filter ??= emptyRecord();
      filter[name] = value;
    }
  }
  if (filter !== undefined) {
    result.filter = filter;
  }
  return result;
}

/**
 * A list query's `filter`: an object whose DTO, `type`, declares each filter the list takes, from its `filter[name]`
 * parameter. A filter the DTO doesn't declare is a 400 naming `filter[name]`.
 */
export function ListFilter(type: () => Class<object>): PropertyDecorator {
  return applyDecorators(
    IsOptional(),
    IsObject(),
    ValidateNested(),
    Type(type),
  );
}

/** As the contract caps a list of ids. */
const MAX_IDS = 100;

/** An id from a list's text: a positive integer in digits only, or NaN, which the rules refuse. */
function idOf(text: string): number {
  const id = /^\d+$/.test(text) ? Number(text) : Number.NaN;
  return Number.isSafeInteger(id) ? id : Number.NaN;
}

/**
 * A filter that takes a comma-separated list of ids, such as `filter[ids]=3,1,2`, read as [3, 1, 2]: from 1 to 100
 * positive integers.
 */
export function IdList(): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.split(',').map(idOf) : value,
    ),
    IsArray(),
    ArrayMinSize(1),
    ArrayMaxSize(MAX_IDS),
    IsInt({ each: true }),
    Min(1, { each: true }),
  );
}

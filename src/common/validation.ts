import {
  type ArgumentMetadata,
  BadRequestException,
  ValidationPipe,
  type ValidationError,
} from '@nestjs/common';
import { ValidationTypes } from 'class-validator';
import type { FieldErrorDto } from './problem.dto';

/** A 400 naming each field that breaks its rules, in the problem's `errors`. */
export class ValidationFailedException extends BadRequestException {
  constructor(readonly errors: FieldErrorDto[]) {
    super('The request has fields that are not valid', {
      errorCode: 'validation_failed',
    });
  }
}

/**
 * The app's validation of every body, query and path parameter by its DTO: a field the DTO doesn't declare is refused,
 * and what passes reaches the handler as the DTO's class, converted (`?limit=10` as the number 10). A failure is a 400
 * naming each field.
 */
export function createValidationPipe(): ValidationPipe {
  return new AppValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) =>
      new ValidationFailedException(fieldErrorsOf(errors)),
  });
}

/**
 * Nest's ValidationPipe, which also refuses the fields it would drop without a word: class-transformer passes over a
 * field named like a member of Object.prototype (`valueOf`, `constructor`, `__proto__`), so the DTO's whitelist never
 * sees it.
 */
class AppValidationPipe extends ValidationPipe {
  override async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    const hidden = this.toValidate(metadata) ? hiddenFieldsIn(value) : [];
    if (hidden.length === 0) {
      return super.transform(value, metadata);
    }
    // One answer for every field that fails: these, and those the DTO's rules refuse.
    try {
      await super.transform(value, metadata);
    } catch (error) {
      if (error instanceof ValidationFailedException) {
        throw new ValidationFailedException([...hidden, ...error.errors]);
      }
      throw error;
    }
    throw new ValidationFailedException(hidden);
  }
}

/**
 * The fields named like a member of Object.prototype, at any depth. It walks a queue rather than recursing, since the
 * caller chooses the depth.
 */
function hiddenFieldsIn(value: unknown): FieldErrorDto[] {
  const found: FieldErrorDto[] = [];
  const pending: { value: unknown; path?: string }[] = [{ value }];
  for (let index = 0; index < pending.length; index += 1) {
    const { value: item, path } = pending[index];
    for (const [key, child] of entriesOf(item)) {
      const field = pathOf(path, key);
      if (key in Object.prototype) {
        found.push({ field, message: `property ${key} should not exist` });
      } else {
        pending.push({ value: child, path: field });
      }
    }
  }
  return found;
}

/** An object's or an array's entries, an array's indexes as text; none for any other value. */
function entriesOf(value: unknown): [string, unknown][] {
  if (Array.isArray(value)) {
    return value.map((item: unknown, index): [string, unknown] => [
      String(index),
      item,
    ]);
  }
  return isRecord(value) ? Object.entries(value) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Each failing field, by its path in the request, with one message. */
function fieldErrorsOf(
  errors: readonly ValidationError[],
  parent?: string,
): FieldErrorDto[] {
  return errors.flatMap((error) => {
    const field = pathOf(parent, error.property);
    const filters = field === 'filter' ? unknownFiltersIn(error) : [];
    if (filters.length > 0) {
      return filters.map((name) => ({
        field: pathOf(field, name),
        message: `property ${name} should not exist`,
      }));
    }
    // class-validator lists a field's failed rules from its last decorator up, so the last one listed is the first
    // written: a DTO states a field's type before its range, and "must be an integer" beats "must not be over 100".
    const message = Object.values(error.constraints ?? {}).at(-1);
    return [
      ...(message === undefined ? [] : [{ field, message }]),
      ...fieldErrorsOf(error.children ?? [], field),
    ];
  });
}

/**
 * The filters a list without filters was sent: it reads every `filter[name]` as one field it doesn't declare,
 * `filter`, and the problem names each as the query wrote it, as a list with filters does.
 */
function unknownFiltersIn(error: ValidationError): string[] {
  const value: unknown = error.value;
  return error.constraints?.[ValidationTypes.WHITELIST] !== undefined &&
    isRecord(value)
    ? Object.keys(value)
    : [];
}

/**
 * A field's path: `lines[0].quantity` for a body, and `filter[ids]` for a list's filter, as the query writes it
 * (`parseQuery` reads each `filter[name]` into one `filter` object).
 */
function pathOf(parent: string | undefined, property: string): string {
  if (parent === undefined) {
    return property;
  }
  if (/^\d+$/.test(property) || parent === 'filter') {
    return `${parent}[${property}]`;
  }
  return `${parent}.${property}`;
}

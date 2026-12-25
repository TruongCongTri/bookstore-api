import {
  BadRequestException,
  ValidationPipe,
  type ValidationError,
} from '@nestjs/common';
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
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) =>
      new ValidationFailedException(fieldErrorsOf(errors)),
  });
}

/** Each failing field, by its path in the request, with one message. */
function fieldErrorsOf(
  errors: readonly ValidationError[],
  parent?: string,
): FieldErrorDto[] {
  return errors.flatMap((error) => {
    const field = pathOf(parent, error.property);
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

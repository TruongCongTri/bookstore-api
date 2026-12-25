import { ApiProperty } from '@nestjs/swagger';

/** A field that failed validation. */
export class FieldErrorDto {
  /** The field, as the request names it: `limit`, `filter[ids]`, `lines[0].quantity`. */
  field: string;

  /** What is wrong with it, for a person to read. */
  message: string;
}

/**
 * An error answer: an RFC 9457 problem document, sent as `application/problem+json`. Clients branch on `status` and
 * `code`, never on the text.
 */
export class ProblemDto {
  /** Always `about:blank`: the status and the code say what went wrong. */
  type: string;

  /** The status's standard phrase, such as `Not Found`. */
  title: string;

  /** The HTTP status. */
  @ApiProperty({ type: 'integer' })
  status: number;

  /** What went wrong in this case, for a person to read. Never on a 5xx. */
  detail?: string;

  /** What went wrong, for a program: `validation_failed`, `out_of_stock`, or else the status's name in snake case, such as `not_found`. */
  code: string;

  /** The request's id, also in the `X-Request-Id` header: the caller's own when it sent one. It finds the request in the logs. */
  requestId?: string;

  /** For `validation_failed`: each field that failed, and why. */
  errors?: FieldErrorDto[];
}

import { BadRequestException } from '@nestjs/common';
import type { FieldErrorDto } from './problem.dto';

// Stand-in for the red run.
export class ValidationFailedException extends BadRequestException {
  constructor(readonly errors: FieldErrorDto[]) {
    super();
  }
}

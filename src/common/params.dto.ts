import { Transform } from 'class-transformer';
import { IsInt, IsUUID, Max, Min } from 'class-validator';
import { INT4_MAX, integerFrom } from './integers';

/**
 * `:id` as a public id, a positive integer that Postgres's `integer` holds: `@Param() { id }: IdParamDto`. A route
 * takes its path parameters as a DTO so that they're checked: one typed as a primitive (`@Param('id') id: number`)
 * is converted but never checked, and `abc` would reach the handler as NaN.
 */
export class IdParamDto {
  @Transform(({ value }: { value: unknown }) => integerFrom(value))
  @IsInt()
  @Min(1)
  @Max(INT4_MAX)
  id: number;
}

/** `:id` as a UUID, such as a row's own key: `@Param() { id }: UuidParamDto`. */
export class UuidParamDto {
  @IsUUID()
  id: string;
}

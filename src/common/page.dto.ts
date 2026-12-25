import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { integerFrom } from './integers';

/**
 * What every list's query takes. A list's own query DTO extends it with `sort`, `@IsIn` the sorts its `defineList`
 * names, and `filter`, through `@ListFilter`.
 */
export class PageQueryDto {
  /** How many items the page holds, from 1 to 100. */
  @ApiPropertyOptional({ type: 'integer' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => integerFrom(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 24;

  /** Where the page starts: the previous page's `meta.nextCursor`, passed back as it is. */
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  cursor?: string;
}

/** A page's `meta`, beside its `data`. */
export class PageMetaDto {
  /** The next page's cursor, or null on the last page. */
  nextCursor: string | null;

  /** How many items a page holds at most: the query's `limit`, or 24. */
  @ApiProperty({ type: 'integer' })
  limit: number;
}

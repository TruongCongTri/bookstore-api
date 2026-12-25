import { IsOptional, IsString } from 'class-validator';
import { createValidationPipe, ValidationFailedException } from './validation';

/** A list that takes `filter` as one text, as a search box might. */
class SearchQueryDto {
  @IsOptional()
  @IsString()
  filter?: string;
}

describe('The validation pipe', () => {
  it('names a rule that a declared filter breaks by the filter, not by the names inside it', async () => {
    const read = createValidationPipe().transform(
      { filter: { a: '1' } },
      { type: 'query', metatype: SearchQueryDto },
    );
    await expect(read).rejects.toBeInstanceOf(ValidationFailedException);
    await expect(read).rejects.toMatchObject({
      errors: [{ field: 'filter', message: 'filter must be a string' }],
    });
  });
});

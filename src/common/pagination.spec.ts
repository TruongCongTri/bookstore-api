import { defineList, type Key, type KeyType } from './pagination';
import { ValidationFailedException } from './validation';

/** What `read` throws, or undefined when it returns. */
function errorOf(read: () => unknown): unknown {
  try {
    read();
    return undefined;
  } catch (error) {
    return error;
  }
}

describe("A list's cursors", () => {
  const books = defineList('books', {
    newest: ['timestamp', 'integer'],
    title: ['string', 'integer'],
  });
  const rows = [
    { id: 3, publishedAt: '2026-01-03T00:00:00.000Z' },
    { id: 2, publishedAt: '2026-01-02T00:00:00.000Z' },
    { id: 1, publishedAt: '2026-01-01T00:00:00.000Z' },
  ];
  const keyOf = (row: { id: number; publishedAt: string }): Key => [
    row.publishedAt,
    row.id,
  ];

  it('start the next page after the last row shown, and the last page has none', () => {
    const first = books.page(rows, { limit: 2, sort: 'newest' }, keyOf);
    expect(first.data).toEqual(rows.slice(0, 2));
    expect(first.meta).toEqual({ nextCursor: expect.any(String), limit: 2 });
    expect(
      books.after({
        cursor: first.meta.nextCursor ?? undefined,
        sort: 'newest',
      }),
    ).toEqual(['2026-01-02T00:00:00.000Z', 2]);
    const last = books.page(rows.slice(2), { limit: 2, sort: 'newest' }, keyOf);
    expect(last.meta).toEqual({ nextCursor: null, limit: 2 });
  });

  it('read no cursor as the first page', () => {
    expect(books.after({ sort: 'newest' })).toBeUndefined();
  });

  // Each made by a list of the same name whose key has other types, as a cursor written by hand would be.
  it.each<[string, readonly KeyType[], Key]>([
    ['a timestamp that is not one', ['string', 'integer'], ['yesterday', 2]],
    [
      'an id written as text',
      ['timestamp', 'string'],
      ['2026-01-02T00:00:00.000Z', '2'],
    ],
    ['too short', ['timestamp'], ['2026-01-02T00:00:00.000Z']],
    [
      'too long',
      ['timestamp', 'integer', 'integer'],
      ['2026-01-02T00:00:00.000Z', 2, 3],
    ],
  ])(
    'answer 400 naming cursor for a cursor whose key is %s',
    (_case, types, key) => {
      const crafted = defineList('books', { newest: types }).page(
        [key, key],
        { limit: 1, sort: 'newest' },
        (row) => row,
      ).meta.nextCursor;
      expect(crafted).toEqual(expect.any(String));
      const error = errorOf(() =>
        books.after({ cursor: crafted ?? undefined, sort: 'newest' }),
      );
      expect(error).toBeInstanceOf(ValidationFailedException);
      expect(error).toMatchObject({
        errors: [{ field: 'cursor', message: expect.any(String) }],
      });
    },
  );
});

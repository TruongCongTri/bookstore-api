import { Get, Query } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { IsIn, IsOptional } from 'class-validator';
import request, { type Response } from 'supertest';
import { PageQueryDto } from '../src/common/page.dto';
import { defineList, type Key, type Page } from '../src/common/pagination';
import { IdList, ListFilter } from '../src/common/query';
import { StoreController } from '../src/common/route-groups';
import { createTestApp } from './create-test-app';
import { isRecord } from './support';

interface Book {
  id: number;
  title: string;
  publishedAt: string;
}

// 60 books, which the default limit reads in pages of 24, 24 and 12. Two share each day and each title, so
// every sort needs its tiebreaker, the id.
const BOOKS: Book[] = Array.from({ length: 60 }, (_, index) => ({
  id: index + 1,
  title: `Book ${String(((index % 30) * 7) % 30).padStart(2, '0')}`,
  publishedAt: new Date(
    Date.UTC(2026, 0, 1 + Math.floor(index / 2)),
  ).toISOString(),
}));

type BookSort = 'newest' | 'oldest' | 'title';

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Each sort's order, the key a page starts after (the sort's column, then the id), and a row at a key. */
const SORTS: Record<
  BookSort,
  {
    compare: (a: Book, b: Book) => number;
    keyOf: (book: Book) => Key;
    at: (key: Key) => Book;
  }
> = {
  newest: {
    compare: (a, b) => byText(b.publishedAt, a.publishedAt) || b.id - a.id,
    keyOf: (book) => [book.publishedAt, book.id],
    at: ([publishedAt, id]) => ({
      id: Number(id),
      title: '',
      publishedAt: String(publishedAt),
    }),
  },
  oldest: {
    compare: (a, b) => byText(a.publishedAt, b.publishedAt) || a.id - b.id,
    keyOf: (book) => [book.publishedAt, book.id],
    at: ([publishedAt, id]) => ({
      id: Number(id),
      title: '',
      publishedAt: String(publishedAt),
    }),
  },
  title: {
    compare: (a, b) => byText(a.title, b.title) || a.id - b.id,
    keyOf: (book) => [book.title, book.id],
    at: ([title, id]) => ({
      id: Number(id),
      title: String(title),
      publishedAt: '',
    }),
  },
};

// newest and oldest have keys of the same types, so only the sort a cursor names tells them apart.
const TEST_BOOKS = defineList('test-books', {
  newest: ['timestamp', 'integer'],
  oldest: ['timestamp', 'integer'],
  title: ['string', 'integer'],
});

class TestBookFilterDto {
  @IsOptional()
  @IdList()
  ids?: number[];
}

class TestBookListQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(TEST_BOOKS.sorts)
  sort: BookSort = 'newest';

  @ListFilter(() => TestBookFilterDto)
  filter?: TestBookFilterDto;
}

/** A list read the way a module's repository reads one, from memory: limit + 1 rows after the cursor's key. */
@StoreController('test-books')
class TestBooksController {
  @Get()
  list(@Query() query: TestBookListQueryDto): Page<Book> {
    const { compare, keyOf, at } = SORTS[query.sort];
    const after = TEST_BOOKS.after(query);
    const ids = query.filter?.ids;
    const rows = BOOKS.filter(
      (book) =>
        (ids === undefined || ids.includes(book.id)) &&
        (after === undefined || compare(book, at(after)) > 0),
    )
      .sort(compare)
      .slice(0, query.limit + 1);
    return TEST_BOOKS.page(rows, query, keyOf);
  }
}

interface Series {
  id: number;
  title: string;
}

const SERIES: Series[] = Array.from({ length: 30 }, (_, index) => ({
  id: index + 1,
  title: `Series ${String(index + 1).padStart(2, '0')}`,
}));

// Another list with a title sort whose key has the same types as test-books' title sort: only the list differs.
const TEST_SERIES = defineList('test-series', {
  title: ['string', 'integer'],
});

class TestSeriesListQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(TEST_SERIES.sorts)
  sort = 'title' as const;
}

@StoreController('test-series')
class TestSeriesController {
  @Get()
  list(@Query() query: TestSeriesListQueryDto): Page<Series> {
    const after = TEST_SERIES.after(query);
    const rows = SERIES.filter(
      (series) => after === undefined || series.id > Number(after[1]),
    ).slice(0, query.limit + 1);
    return TEST_SERIES.page(rows, query, (series) => [series.title, series.id]);
  }
}

interface PageBody {
  data: { id: number }[];
  meta: { nextCursor: string | null; limit: number };
}

function isPageBody(body: unknown): body is PageBody {
  return (
    isRecord(body) &&
    Array.isArray(body.data) &&
    body.data.every((item) => isRecord(item) && typeof item.id === 'number') &&
    isRecord(body.meta) &&
    (body.meta.nextCursor === null ||
      typeof body.meta.nextCursor === 'string') &&
    typeof body.meta.limit === 'number'
  );
}

/** A page's answer: a 200 with the list's envelope. */
function pageOf(response: Response): PageBody {
  expect(response.status).toBe(200);
  const body: unknown = response.body;
  if (!isPageBody(body)) {
    throw new Error(`Not a page of a list: ${JSON.stringify(body)}`);
  }
  return body;
}

describe('A list', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp({
      controllers: [TestBooksController, TestSeriesController],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  // A query as an object, or as raw text for a key an object can't hold, such as __proto__.
  const list = (path: string, query: Record<string, string> | string = {}) =>
    request(app.getHttpServer()).get(path).query(query);
  const books = (query?: Record<string, string> | string) =>
    list('/v1/store/test-books', query);

  /** The errors of the 400 problem that `query` answers, on test-books unless `path` names another list. */
  async function errorsFor(
    query: Record<string, string> | string,
    path = '/v1/store/test-books',
  ): Promise<unknown> {
    const response = await list(path, query);
    expect(response.status).toBe(400);
    expect(response.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    expect(response.body).toMatchObject({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      code: 'validation_failed',
      requestId: expect.any(String),
    });
    const body: unknown = response.body;
    return isRecord(body) ? body.errors : undefined;
  }

  const naming = (field: string) => [{ field, message: expect.any(String) }];

  it.each([
    ['limit=101', { limit: '101' }, 'limit'],
    ['an unknown filter[...]', { 'filter[nope]': '1' }, 'filter[nope]'],
    ['a cursor the API did not make', { cursor: 'not-a-cursor' }, 'cursor'],
    [
      "the web stand-in's cursor",
      { cursor: Buffer.from('o:24').toString('base64url') },
      'cursor',
    ],
  ])(
    'answers 400 problem+json naming the field for %s',
    async (_case, query, field) => {
      expect(await errorsFor(query)).toEqual(naming(field));
    },
  );

  it("answers 400 naming cursor for another list's cursor, or one made for another sort", async () => {
    const series = pageOf(await list('/v1/store/test-series'));
    const newest = pageOf(await books({ sort: 'newest' }));
    expect(series.meta.nextCursor).toEqual(expect.any(String));
    expect(newest.meta.nextCursor).toEqual(expect.any(String));
    // Each fits the key types of the sort it's sent with: only the list or the sort it names is wrong.
    expect(
      await errorsFor({
        sort: 'title',
        cursor: String(series.meta.nextCursor),
      }),
    ).toEqual(naming('cursor'));
    expect(
      await errorsFor({
        sort: 'oldest',
        cursor: String(newest.meta.nextCursor),
      }),
    ).toEqual(naming('cursor'));
  });

  it.each<BookSort>(['newest', 'oldest', 'title'])(
    'reads 24 items by default, and following nextCursor reads each item once in the %s order, until a null nextCursor',
    async (sort) => {
      const read: number[] = [];
      const sizes: number[] = [];
      let cursor: string | null = null;
      // At most 10 pages, so a cursor that never ends fails the test instead of hanging it.
      for (let pages = 0; pages < 10; pages += 1) {
        const page = pageOf(
          await books(cursor === null ? { sort } : { sort, cursor }),
        );
        expect(page.meta.limit).toBe(24);
        read.push(...page.data.map((item) => item.id));
        sizes.push(page.data.length);
        cursor = page.meta.nextCursor;
        if (cursor === null) {
          break;
        }
      }
      expect(sizes).toEqual([24, 24, 12]);
      expect(read).toEqual(
        [...BOOKS].sort(SORTS[sort].compare).map((book) => book.id),
      );
    },
  );

  it.each([1, 10, 100])(
    'reads limit=%i as a number, with that many items at most',
    async (limit) => {
      const page = pageOf(await books({ limit: String(limit) }));
      expect(page.meta.limit).toBe(limit);
      expect(page.data).toHaveLength(Math.min(limit, BOOKS.length));
      expect(page.meta.nextCursor === null).toBe(limit >= BOOKS.length);
    },
  );

  it('ends on a full last page with a null nextCursor', async () => {
    const first = pageOf(await books({ limit: '30' }));
    expect(first.data).toHaveLength(30);
    expect(first.meta.nextCursor).toEqual(expect.any(String));
    const last = pageOf(
      await books({ limit: '30', cursor: String(first.meta.nextCursor) }),
    );
    expect(last.data).toHaveLength(30);
    expect(last.meta.nextCursor).toBeNull();
  });

  it("names limit=abc's broken rule as the type, not the range", async () => {
    expect(await errorsFor({ limit: 'abc' })).toEqual([
      { field: 'limit', message: expect.stringContaining('integer') },
    ]);
  });

  it.each(['0', '1.5', 'abc', '', '-1'])(
    'answers 400 naming limit for limit=%p',
    async (limit) => {
      expect(await errorsFor({ limit })).toEqual(naming('limit'));
    },
  );

  it('answers 400 naming sort for a sort the list does not take', async () => {
    expect(await errorsFor({ sort: 'price' })).toEqual(naming('sort'));
  });

  it('answers 400 naming a parameter the list does not take', async () => {
    expect(await errorsFor({ page: '2' })).toEqual(naming('page'));
  });

  it('answers 400 naming filter for a filter parameter without a name, even beside named ones', async () => {
    expect(await errorsFor({ filter: '1', 'filter[ids]': '2' })).toEqual(
      expect.arrayContaining(naming('filter')),
    );
  });

  it("filters by filter[ids], a comma-separated list, keeping the list's order", async () => {
    const page = pageOf(await books({ 'filter[ids]': '3,1,2' }));
    expect(page.data.map((item) => item.id)).toEqual([3, 2, 1]);
    expect(page.meta.nextCursor).toBeNull();
  });

  it('takes up to 100 ids in filter[ids]', async () => {
    const ids = Array.from({ length: 100 }, (_, index) => index + 1);
    const page = pageOf(
      await books({ 'filter[ids]': ids.join(','), limit: '100' }),
    );
    expect(page.data).toHaveLength(BOOKS.length);
  });

  it.each([
    ['101 ids', Array.from({ length: 101 }, (_, index) => index + 1).join(',')],
    ['an id that is not a number', '1,x'],
    ['an id of 0', '0'],
    ['a negative id', '-1'],
    ['a fraction', '1.5'],
    ['an empty id', '1,,2'],
  ])('answers 400 naming filter[ids] for %s', async (_case, ids) => {
    expect(await errorsFor({ 'filter[ids]': ids })).toEqual(
      naming('filter[ids]'),
    );
  });

  it("answers 400 naming filter[ids] for an id above what Postgres's integer holds", async () => {
    expect(await errorsFor({ 'filter[ids]': '1,2147483648' })).toEqual(
      naming('filter[ids]'),
    );
  });

  it("takes an id as large as Postgres's integer holds in filter[ids]", async () => {
    const page = pageOf(await books({ 'filter[ids]': '2147483647' }));
    expect(page.data).toEqual([]);
  });

  it.each(['0x10', '1e1', ' 10', '+10'])(
    'answers 400 naming limit for limit=%p, which is not written in digits',
    async (limit) => {
      expect(await errorsFor({ limit })).toEqual(naming('limit'));
    },
  );

  it.each([
    ['valueOf', 'valueOf=1'],
    ['constructor', 'constructor=1'],
    ['__proto__', '__proto__=1'],
    ['filter[toString]', 'filter[toString]=1'],
    ['filter[__proto__]', 'filter[__proto__]=1'],
  ])(
    'answers 400 naming %s, a parameter named like a member of Object.prototype',
    async (field, query) => {
      expect(await errorsFor(query)).toEqual(naming(field));
    },
  );

  it.each(['0x10', '1e1', '+7'])(
    'answers 400 naming filter[ids] for the id %p, which is not written in digits',
    async (id) => {
      expect(await errorsFor({ 'filter[ids]': id })).toEqual(
        naming('filter[ids]'),
      );
    },
  );

  it('names a parameter named like a member of Object.prototype beside the others that fail', async () => {
    const errors = await errorsFor('valueOf=1&limit=101');
    expect(errors).toHaveLength(2);
    expect(errors).toEqual(
      expect.arrayContaining([...naming('valueOf'), ...naming('limit')]),
    );
  });

  it('names each filter[name] as the query wrote it, on a list without filters', async () => {
    const errors = await errorsFor(
      { 'filter[nope]': '1', 'filter[ids]': '2' },
      '/v1/store/test-series',
    );
    expect(errors).toHaveLength(2);
    expect(errors).toEqual(
      expect.arrayContaining([
        ...naming('filter[nope]'),
        ...naming('filter[ids]'),
      ]),
    );
  });
});

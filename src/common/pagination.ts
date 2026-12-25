import type { PageMetaDto } from './page.dto';

// Stand-in for the red run: one page, never a cursor.
export type KeyType = 'integer' | 'string' | 'uuid' | 'timestamp';

export type Key = readonly (string | number)[];

export interface Page<T> {
  data: T[];
  meta: PageMetaDto;
}

export interface ListDefinition<S extends string> {
  readonly name: string;
  readonly sorts: readonly S[];
  after(query: { cursor?: string; sort: S }): Key | undefined;
  page<Row>(
    rows: readonly Row[],
    query: { limit: number; sort: S },
    keyOf: (row: Row) => Key,
  ): Page<Row>;
}

export function defineList<S extends string>(
  name: string,
  sorts: Record<S, readonly KeyType[]>,
): ListDefinition<S> {
  const names: S[] = [];
  for (const sort in sorts) {
    names.push(sort);
  }
  return {
    name,
    sorts: names,
    after: () => undefined,
    page: (rows, query) => ({
      data: [...rows],
      meta: { nextCursor: null, limit: query.limit },
    }),
  };
}

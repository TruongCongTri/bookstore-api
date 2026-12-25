// Stand-in for the red run: no rules.
export class PageQueryDto {
  limit: number = 24;
  cursor?: string;
}

export class PageMetaDto {
  nextCursor: string | null;
  limit: number;
}

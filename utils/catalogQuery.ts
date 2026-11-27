import { readPage, type Page } from './pagination';

type SortOrder = 'asc' | 'desc';

export type CatalogPage = Page & {
  search: string;
  orderBy: { name?: SortOrder; createdAt?: SortOrder };
};

export function readCatalogPage(query: { page?: unknown; limit?: unknown; search?: unknown; sortBy?: unknown; order?: unknown }): CatalogPage | null {
  const order = query.order ?? 'desc';
  if (order !== 'asc' && order !== 'desc') return null;
  return {
    ...readPage(query, 9),
    search: typeof query.search === 'string' ? query.search : '',
    orderBy: query.sortBy === 'name' ? { name: order } : { createdAt: order },
  };
}

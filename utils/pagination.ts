export function readPage(query: { page?: unknown; limit?: unknown }, defaultLimit: number) {
  return {
    page: parseInt(String(query.page)) || 1,
    limit: parseInt(String(query.limit)) || defaultLimit,
  };
}

export type Page = ReturnType<typeof readPage>;

export function pageWindow({ page, limit }: Page) {
  return { skip: (page - 1) * limit, take: limit };
}

export function pagination({ page, limit }: Page, total: number) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

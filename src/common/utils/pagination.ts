import { PaginatedResponse } from '@common/dto/paginated-response.dto'

export function paginationToSkipTake(
  page: number,
  page_size: number,
): { skip: number; take: number } {
  return { skip: (page - 1) * page_size, take: page_size }
}

export function buildPagination<T>(
  items: T[],
  total: number,
  page: number,
  page_size: number,
): PaginatedResponse<T> {
  const total_pages =
    page_size > 0 ? Math.max(1, Math.ceil(total / page_size)) : 1
  return { items, total, page, page_size, total_pages }
}

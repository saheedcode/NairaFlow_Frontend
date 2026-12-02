import { useMemo } from 'react'
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { fetchCursor, fetchPage } from '../lib/api/pagination.js'

/**
 * Page-number list (wallet transactions). One cache entry per (queryKey, page, pageSize); the previous page stays on screen
 * while the next one loads, so the table does not flash empty.
 * @param {{ queryKey: any[], path: string, page?: number, pageSize?: number, params?: object, enabled?: boolean } & object} args
 */
export function usePageQuery({ queryKey, path, page = 1, pageSize, params, enabled = true, ...options }) {
  return useQuery({
    queryKey: [...queryKey, { page, pageSize, ...params }],
    queryFn: ({ signal }) => fetchPage({ path, page, page_size: pageSize, params, signal }),
    placeholderData: keepPreviousData,
    enabled,
    ...options,
  })
}

/**
 * Cursor list with "Load more" (withdrawal history). `items` is every loaded row in order.
 * Use `fetchNextPage` / `hasNextPage` / `isFetchingNextPage` for the button.
 * @param {{ queryKey: any[], path: string, pageSize?: number, params?: object, enabled?: boolean } & object} args
 */
export function useCursorList({ queryKey, path, pageSize, params, enabled = true, ...options }) {
  const query = useInfiniteQuery({
    queryKey: [...queryKey, { pageSize, ...params }],
    queryFn: ({ pageParam, signal }) => fetchCursor({ path, cursor: pageParam, page_size: pageSize, params, signal }),
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled,
    ...options,
  })
  const items = useMemo(() => (query.data ? query.data.pages.flatMap((p) => p.results) : []), [query.data])
  return { ...query, items }
}

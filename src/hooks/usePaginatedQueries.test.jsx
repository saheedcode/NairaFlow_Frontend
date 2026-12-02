import { describe, expect, it } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { createQueryClient } from '../lib/queryClient.js'
import { useCursorList, usePageQuery } from './usePaginatedQueries.js'

const BASE = 'http://localhost:5173/api/v1'
const wrapper = ({ children }) => <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>

describe('usePageQuery', () => {
  it('loads a page, then another page while keeping the previous rows on screen', async () => {
    server.use(
      http.get(`${BASE}/wallet/transactions/`, ({ request }) => {
        const page = Number(new URL(request.url).searchParams.get('page') || 1)
        return HttpResponse.json({
          count: 40,
          next: page < 2 ? `${BASE}/wallet/transactions/?page=${page + 1}` : null,
          previous: page > 1 ? `${BASE}/wallet/transactions/` : null,
          results: [{ id: page }],
        })
      })
    )
    const { result, rerender } = renderHook(
      ({ page }) => usePageQuery({ queryKey: ['t'], path: 'wallet/transactions/', page, pageSize: 20 }),
      { wrapper, initialProps: { page: 1 } }
    )
    await waitFor(() => expect(result.current.data?.results).toEqual([{ id: 1 }]))
    expect(result.current.data).toMatchObject({ page: 1, totalPages: 2, hasNext: true, hasPrevious: false })
    rerender({ page: 2 })
    expect(result.current.data.results).toEqual([{ id: 1 }]) // placeholder while page 2 loads
    await waitFor(() => expect(result.current.data?.results).toEqual([{ id: 2 }]))
    expect(result.current.data).toMatchObject({ page: 2, hasNext: false, hasPrevious: true })
  })
})

describe('useCursorList', () => {
  it('loads more pages by cursor and flattens the rows', async () => {
    const cursors = []
    server.use(
      http.get(`${BASE}/wallet/withdrawals/`, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor')
        cursors.push(cursor)
        return cursor
          ? HttpResponse.json({ next: null, previous: null, results: [{ id: 3 }] })
          : HttpResponse.json({ next: `${BASE}/wallet/withdrawals/?cursor=c2`, previous: null, results: [{ id: 1 }, { id: 2 }] })
      })
    )
    const { result } = renderHook(() => useCursorList({ queryKey: ['w'], path: 'wallet/withdrawals/', pageSize: 2 }), { wrapper })
    await waitFor(() => expect(result.current.items).toEqual([{ id: 1 }, { id: 2 }]))
    expect(result.current.hasNextPage).toBe(true)
    result.current.fetchNextPage()
    await waitFor(() => expect(result.current.items).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]))
    expect(result.current.hasNextPage).toBe(false)
    expect(cursors).toEqual([null, 'c2'])
  })
})

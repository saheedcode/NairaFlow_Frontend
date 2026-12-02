// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import { ApiError, clearSession, configureClient, fetchCursor, fetchPage, linkParam } from './index.js'

const BASE = 'http://localhost:5173/api/v1'
const TX = `${BASE}/wallet/transactions/`
const WD = `${BASE}/wallet/withdrawals/`

beforeEach(() => {
  clearSession()
  configureClient({ baseUrl: BASE, retryBaseMs: 0 })
})
afterEach(() => vi.restoreAllMocks())

const pageBody = (over = {}) => ({
  count: 45,
  next: `${TX}?page=3&page_size=20`,
  previous: `${TX}?page_size=20`,
  results: [{ id: 1 }],
  ...over,
})

describe('fetchPage (page-number lists)', () => {
  it('sends page and page_size, parses next/previous and computes totals', async () => {
    let url
    server.use(
      http.get(TX, ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json(pageBody())
      })
    )
    const out = await fetchPage({ path: 'wallet/transactions/', page: 2, page_size: 20, params: { direction: 'in', status: '' } })
    expect(url.search).toBe('?direction=in&page=2&page_size=20')
    expect(out).toMatchObject({
      count: 45,
      page: 2,
      pageSize: 20,
      totalPages: 3,
      nextPage: 3,
      previousPage: 1,
      hasNext: true,
      hasPrevious: true,
    })
    expect(out.results).toEqual([{ id: 1 }])
  })

  it('treats a previous link without a page param as page 1 and the last page as having no next', async () => {
    server.use(http.get(TX, () => HttpResponse.json(pageBody({ next: null }))))
    const out = await fetchPage({ path: 'wallet/transactions/', page: 3, page_size: 20 })
    expect(out).toMatchObject({ nextPage: null, hasNext: false, previousPage: 1 })
  })

  it('omits page when not requested and clamps page_size to 1..100', async () => {
    const urls = []
    server.use(
      http.get(TX, ({ request }) => {
        urls.push(new URL(request.url).search)
        return HttpResponse.json({ count: 0, next: null, previous: null, results: [] })
      })
    )
    await fetchPage({ path: 'wallet/transactions/', page_size: 500 })
    await fetchPage({ path: 'wallet/transactions/', page_size: 0, page: 'abc' })
    expect(urls).toEqual(['?page_size=100', ''])
  })

  it('accepts a proxy scheme mismatch (http link for an https API) and relative links', async () => {
    configureClient({ baseUrl: 'https://api.example.com/api/v1' })
    server.use(
      http.get('https://api.example.com/api/v1/wallet/transactions/', () =>
        HttpResponse.json(pageBody({ next: 'http://api.example.com/api/v1/wallet/transactions/?page=2', previous: null }))
      )
    )
    expect((await fetchPage({ path: 'wallet/transactions/' })).nextPage).toBe(2)
    expect(linkParam('/api/v1/wallet/transactions/?page=7', 'page')).toBe('7')
  })

  it.each([
    ['another host', 'https://evil.example.net/api/v1/wallet/transactions/?page=2'],
    ['another port', 'http://localhost:9999/api/v1/wallet/transactions/?page=2'],
    ['a javascript: url', 'javascript:alert(1)'],
    ['a lookalike host', 'http://localhost:5173.evil.example/api/v1/wallet/transactions/?page=2'],
  ])('rejects a next link on %s without following it', async (_name, next) => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    server.use(http.get(TX, () => HttpResponse.json(pageBody({ next }))))
    await expect(fetchPage({ path: 'wallet/transactions/' })).rejects.toMatchObject({ code: 'invalid_response' })
    expect(fetchSpy.mock.calls.map((c) => String(c[0])).every((u) => u.startsWith(BASE))).toBe(true)
  })

  it('rejects malformed responses and bad page numbers', async () => {
    server.use(http.get(TX, () => HttpResponse.json({ nope: true })))
    await expect(fetchPage({ path: 'wallet/transactions/' })).rejects.toBeInstanceOf(ApiError)
    server.use(http.get(TX, () => HttpResponse.json(pageBody({ next: `${TX}?page=abc` }))))
    await expect(fetchPage({ path: 'wallet/transactions/' })).rejects.toMatchObject({ code: 'invalid_response' })
    server.use(http.get(TX, () => HttpResponse.json(pageBody({ next: `${TX}` }))))
    await expect(fetchPage({ path: 'wallet/transactions/' })).rejects.toMatchObject({ code: 'invalid_response' })
  })

  it('passes server errors through as ApiError', async () => {
    server.use(http.get(TX, () => HttpResponse.json({ detail: 'Invalid page.' }, { status: 404 })))
    await expect(fetchPage({ path: 'wallet/transactions/', page: 9 })).rejects.toMatchObject({ status: 404 })
  })
})

describe('fetchCursor (cursor lists)', () => {
  it('sends cursor and page_size and extracts the next cursor from the link', async () => {
    let url
    server.use(
      http.get(WD, ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({ next: `${WD}?cursor=cD0yMDI2&page_size=20`, previous: null, results: [{ id: 5 }] })
      })
    )
    const out = await fetchCursor({ path: 'wallet/withdrawals/', cursor: 'abc123', page_size: 20 })
    expect(url.search).toBe('?cursor=abc123&page_size=20')
    expect(out).toEqual({ results: [{ id: 5 }], nextCursor: 'cD0yMDI2', previousCursor: null, hasNext: true, hasPrevious: false })
  })

  it('has no next cursor at the end of the list and sends no cursor on the first call', async () => {
    let search
    server.use(
      http.get(WD, ({ request }) => {
        search = new URL(request.url).search
        return HttpResponse.json({ next: null, previous: `${WD}?cursor=prev1`, results: [] })
      })
    )
    const out = await fetchCursor({ path: 'wallet/withdrawals/', cursor: null })
    expect(search).toBe('')
    expect(out).toMatchObject({ nextCursor: null, hasNext: false, previousCursor: 'prev1', hasPrevious: true })
  })

  it('rejects a foreign-origin next link and a link without a cursor', async () => {
    server.use(http.get(WD, () => HttpResponse.json({ next: 'https://evil.example.net/?cursor=x', previous: null, results: [] })))
    await expect(fetchCursor({ path: 'wallet/withdrawals/' })).rejects.toMatchObject({ code: 'invalid_response' })
    server.use(http.get(WD, () => HttpResponse.json({ next: `${WD}?page_size=20`, previous: null, results: [] })))
    await expect(fetchCursor({ path: 'wallet/withdrawals/' })).rejects.toMatchObject({ code: 'invalid_response' })
  })
})

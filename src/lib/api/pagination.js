import { get, getApiBase } from './client.js'
import { ApiError } from './errors.js'

// Two list styles exist in the contract (docs/FRONTEND-API-ROUTES.md):
//   page-number: wallet/transactions/            -> { count, next, previous, results }, params page + page_size (default 20, max 100)
//   cursor:      wallet/withdrawals/ and admin/earnings/withdrawals/ -> { next, previous, results }, params cursor + page_size
// `next` / `previous` are absolute URLs built by the server. We NEVER fetch them: we only read the `page` or `cursor`
// value out of them and call the same API path again through the normal client (auth, refresh, errors).

export const MAX_PAGE_SIZE = 100

const invalid = (why) => new ApiError({ status: 0, code: 'invalid_response', serverMessage: why })

/** Whole number 1..100, or undefined (let the server use its default). */
function clampPageSize(n) {
  const v = Number(n)
  return Number.isInteger(v) && v >= 1 ? Math.min(v, MAX_PAGE_SIZE) : undefined
}

/** A page number the caller supplied: whole number >= 1, else undefined. */
const cleanPage = (n) => (Number.isInteger(Number(n)) && Number(n) >= 1 ? Number(n) : undefined)

/**
 * Read one query parameter out of a pagination link, accepting ONLY links that point at our own API host.
 * Scheme differences (http vs https) are tolerated because a TLS-terminating proxy can make Django build `http://` links
 * for an `https://` API; we only parse the link, so that is harmless. A foreign host is rejected.
 * @returns {string|null} null when there is no link
 */
export function linkParam(link, name) {
  if (link == null || link === '') return null
  if (typeof link !== 'string') throw invalid('Pagination link is not a string.')
  let url
  try {
    const base = new URL(getApiBase())
    url = new URL(link, base) // a relative link resolves against our own API origin
    if (!/^https?:$/.test(url.protocol) || url.host !== base.host) throw new Error('foreign')
  } catch {
    throw invalid('Pagination link does not point at the API origin.')
  }
  return url.searchParams.get(name)
}

function pageFromLink(link) {
  const raw = linkParam(link, 'page')
  if (raw === null) return null
  if (!/^[1-9]\d{0,8}$/.test(raw)) throw invalid('Pagination link has an invalid page number.')
  return Number(raw)
}

function cursorFromLink(link) {
  const raw = linkParam(link, 'cursor')
  if (raw === null) return null
  if (!raw || raw.length > 2048) throw invalid('Pagination link has an invalid cursor.')
  return raw
}

/**
 * Page-number list.
 * @param {{ path: string, page?: number, page_size?: number, params?: object, signal?: AbortSignal }} args
 * @returns {Promise<{ results: any[], count: number, page: number, pageSize: number|null, totalPages: number|null,
 *   nextPage: number|null, previousPage: number|null, hasNext: boolean, hasPrevious: boolean }>}
 */
export async function fetchPage({ path, page, page_size, params, signal } = {}) {
  const pageSize = clampPageSize(page_size)
  const requested = cleanPage(page)
  const current = requested ?? 1
  const data = await get(path, { params: { ...params, page: requested, page_size: pageSize }, signal })
  if (!data || typeof data !== 'object' || !Array.isArray(data.results)) throw invalid('Expected a paginated list.')

  const count = Number.isInteger(data.count) && data.count >= 0 ? data.count : data.results.length
  const nextPage = data.next ? pageFromLink(data.next) : null
  if (data.next && nextPage === null) throw invalid('Next link has no page number.')
  // DRF omits `page` from the previous link when it points at page 1.
  const previousPage = data.previous ? (pageFromLink(data.previous) ?? 1) : null

  return {
    results: data.results,
    count,
    page: current,
    pageSize: pageSize ?? null,
    totalPages: pageSize ? Math.max(1, Math.ceil(count / pageSize)) : null,
    nextPage,
    previousPage,
    hasNext: nextPage !== null,
    hasPrevious: previousPage !== null,
  }
}

/**
 * Cursor list.
 * @param {{ path: string, cursor?: string|null, page_size?: number, params?: object, signal?: AbortSignal }} args
 * @returns {Promise<{ results: any[], nextCursor: string|null, previousCursor: string|null, hasNext: boolean, hasPrevious: boolean }>}
 */
export async function fetchCursor({ path, cursor, page_size, params, signal } = {}) {
  const data = await get(path, { params: { ...params, cursor: cursor || undefined, page_size: clampPageSize(page_size) }, signal })
  if (!data || typeof data !== 'object' || !Array.isArray(data.results)) throw invalid('Expected a paginated list.')
  const nextCursor = data.next ? cursorFromLink(data.next) : null
  if (data.next && nextCursor === null) throw invalid('Next link has no cursor.')
  const previousCursor = data.previous ? cursorFromLink(data.previous) : null
  return { results: data.results, nextCursor, previousCursor, hasNext: nextCursor !== null, hasPrevious: previousCursor !== null }
}

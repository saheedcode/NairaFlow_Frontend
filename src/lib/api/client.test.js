// @vitest-environment node
// Node environment on purpose: avoids jsdom/undici AbortSignal incompatibilities and tests the client as plain fetch code.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import {
  ApiError,
  buildLoginUrl,
  clearSession,
  configureClient,
  get,
  post,
  refreshSession,
  setSessionExpiredHandler,
  tokenStore,
} from './index.js'
import { parseRetryAfter } from './errors.js'
import { getErrorMessage } from '../errorMessages.js'

const BASE = 'http://localhost:5173/api/v1'
let expired

beforeEach(() => {
  clearSession()
  configureClient({ baseUrl: BASE, retryBaseMs: 0, timeoutMs: 15_000, getCurrentPath: () => '/dashboard/send' })
  expired = vi.fn()
  setSessionExpiredHandler(expired)
})

const walletHandler = (counter = { n: 0 }, goodToken = 'new') =>
  http.get(`${BASE}/wallet/`, ({ request }) => {
    counter.n++
    return request.headers.get('authorization') === `Bearer ${goodToken}`
      ? HttpResponse.json({ balance_kobo: 1000 })
      : HttpResponse.json({ detail: 'Given token not valid' }, { status: 401 })
  })

const signedIn = () => tokenStore.set({ access: 'old', refresh: 'r1' })

describe('401 -> refresh -> retry', () => {
  it('refreshes once with the refresh token in the JSON body and retries the original request once', async () => {
    signedIn()
    const wallet = { n: 0 }
    let refreshes = 0
    let refreshBody
    let refreshAuth = 'unset'
    server.use(
      walletHandler(wallet),
      http.post(`${BASE}/auth/refresh/`, async ({ request }) => {
        refreshes++
        refreshBody = await request.json()
        refreshAuth = request.headers.get('authorization')
        return HttpResponse.json({ access: 'new', refresh: 'r2' })
      })
    )
    await expect(get('wallet/')).resolves.toEqual({ balance_kobo: 1000 })
    expect(refreshes).toBe(1)
    expect(refreshBody).toEqual({ refresh: 'r1' })
    expect(refreshAuth).toBeNull()
    expect(wallet.n).toBe(2)
    expect(tokenStore.get()).toEqual({ access: 'new', refresh: 'r2' })
  })

  it('two concurrent 401s share exactly one refresh; both are retried; the next refresh uses the NEW refresh token', async () => {
    signedIn()
    const wallet = { n: 0 }
    const refreshBodies = []
    server.use(
      walletHandler(wallet, 'a2'),
      http.post(`${BASE}/auth/refresh/`, async ({ request }) => {
        refreshBodies.push((await request.json()).refresh)
        await delay(30)
        return HttpResponse.json(refreshBodies.length === 1 ? { access: 'a2', refresh: 'r2' } : { access: 'a3', refresh: 'r3' })
      })
    )
    const results = await Promise.all([get('wallet/'), get('wallet/')])
    expect(results).toEqual([{ balance_kobo: 1000 }, { balance_kobo: 1000 }])
    expect(refreshBodies).toEqual(['r1'])
    expect(wallet.n).toBe(4) // 2 first attempts (401) + 2 retries
    // The rotated token replaced the old one: a later refresh must send r2, never r1.
    await expect(refreshSession()).resolves.toBe(true)
    expect(refreshBodies).toEqual(['r1', 'r2'])
    expect(tokenStore.get()).toEqual({ access: 'a3', refresh: 'r3' })
  })

  it('a late 401 that was sent before another request rotated the tokens retries without a second refresh', async () => {
    signedIn()
    let refreshes = 0
    server.use(
      http.get(`${BASE}/slow/`, async ({ request }) => {
        await delay(60) // still in flight while the refresh below completes
        return request.headers.get('authorization') === 'Bearer new'
          ? HttpResponse.json({ ok: true })
          : HttpResponse.json({}, { status: 401 })
      }),
      walletHandler(),
      http.post(`${BASE}/auth/refresh/`, () => {
        refreshes++
        return HttpResponse.json({ access: 'new', refresh: 'r2' })
      })
    )
    const slow = get('slow/')
    await get('wallet/') // 401 -> refresh -> ok, tokens rotated while `slow` is in flight
    await expect(slow).resolves.toEqual({ ok: true })
    expect(refreshes).toBe(1)
  })

  it('does not loop: a second 401 after refresh is returned as an error', async () => {
    signedIn()
    let calls = 0
    server.use(
      http.get(`${BASE}/wallet/`, () => {
        calls++
        return HttpResponse.json({ detail: 'Given token not valid' }, { status: 401 })
      }),
      http.post(`${BASE}/auth/refresh/`, () => HttpResponse.json({ access: 'new', refresh: 'r2' }))
    )
    await expect(get('wallet/')).rejects.toMatchObject({ status: 401 })
    expect(calls).toBe(2)
  })

  it.each([400, 401])('a %i from refresh is a definitive logout: session cleared, expiry signalled with ?next=', async (status) => {
    signedIn()
    server.use(
      walletHandler(),
      http.post(`${BASE}/auth/refresh/`, () => HttpResponse.json({ detail: 'Token is invalid or expired' }, { status }))
    )
    await expect(get('wallet/')).rejects.toBeInstanceOf(ApiError)
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
    expect(expired).toHaveBeenCalledTimes(1)
    expect(expired).toHaveBeenCalledWith({ next: '/dashboard/send' })
    expect(buildLoginUrl('/dashboard/send')).toBe('/login?next=%2Fdashboard%2Fsend')
  })

  it('silent refresh (app bootstrap) does not signal expiry', async () => {
    tokenStore.set({ access: null, refresh: 'r1' })
    server.use(http.post(`${BASE}/auth/refresh/`, () => HttpResponse.json({}, { status: 401 })))
    await expect(refreshSession({ silent: true })).resolves.toBe(false)
    expect(expired).not.toHaveBeenCalled()
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it('a network failure during refresh keeps the session', async () => {
    signedIn()
    server.use(
      walletHandler(),
      http.post(`${BASE}/auth/refresh/`, () => HttpResponse.error())
    )
    await expect(get('wallet/')).rejects.toMatchObject({ code: 'network_error' })
    expect(tokenStore.get()).toEqual({ access: 'old', refresh: 'r1' })
    expect(expired).not.toHaveBeenCalled()
  })

  it.each([500, 503, 429])('a %i from refresh keeps the session so the user can retry', async (status) => {
    signedIn()
    server.use(
      walletHandler(),
      http.post(`${BASE}/auth/refresh/`, () => HttpResponse.json({}, { status }))
    )
    await expect(refreshSession()).rejects.toMatchObject({ status })
    expect(tokenStore.get()).toEqual({ access: 'old', refresh: 'r1' })
    expect(expired).not.toHaveBeenCalled()
  })

  it('with no refresh token there is no session: resolves false and makes no network call', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(refreshSession({ silent: true })).resolves.toBe(false)
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('a 2xx refresh without both tokens ends the session instead of storing half a pair', async () => {
    signedIn()
    server.use(http.post(`${BASE}/auth/refresh/`, () => HttpResponse.json({ access: 'only-access' })))
    await expect(refreshSession({ silent: true })).resolves.toBe(false)
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it('never sends cookies (no credentials: include)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    server.use(http.get(`${BASE}/wallet/`, () => HttpResponse.json({})))
    await get('wallet/', { auth: false })
    expect(fetchSpy.mock.calls[0][1]).not.toHaveProperty('credentials')
    fetchSpy.mockRestore()
  })

  it('refreshOn401: false never triggers a refresh', async () => {
    signedIn()
    let refreshes = 0
    server.use(
      walletHandler(),
      http.post(`${BASE}/auth/refresh/`, () => {
        refreshes++
        return HttpResponse.json({ access: 'n', refresh: 'n' })
      })
    )
    await expect(get('wallet/', { refreshOn401: false })).rejects.toMatchObject({ status: 401 })
    expect(refreshes).toBe(0)
  })
})

describe('error envelope parsing', () => {
  it('parses { error: { code, message, fields, extra } } with request id and Retry-After', async () => {
    server.use(
      http.post(`${BASE}/transfers/`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'daily_limit_exceeded',
              message: 'raw',
              fields: { amount_kobo: ['Too high'] },
              extra: { remaining_kobo: 250050 },
            },
          },
          { status: 422, headers: { 'X-Request-ID': 'srv-1', 'Retry-After': '30' } }
        )
      )
    )
    const err = await post('transfers/', { amount_kobo: 1 }).catch((e) => e)
    expect(err).toMatchObject({
      status: 422,
      code: 'daily_limit_exceeded',
      requestId: 'srv-1',
      retryAfter: 30,
      fields: { amount_kobo: 'Too high' },
    })
    expect(err.message).toContain('₦2,500.50')
  })

  it('parses DRF field dictionaries as validation_error', async () => {
    server.use(http.post(`${BASE}/auth/register/`, () => HttpResponse.json({ email: ['already used'] }, { status: 400 })))
    const err = await post('auth/register/', {}, { auth: false }).catch((e) => e)
    expect(err).toMatchObject({ code: 'validation_error', fields: { email: 'already used' } })
  })

  it('sends X-Request-ID and echoes it when the server does not', async () => {
    let sent
    server.use(
      http.get(`${BASE}/wallet/`, ({ request }) => {
        sent = request.headers.get('x-request-id')
        return HttpResponse.json({ error: { code: 'forbidden' } }, { status: 403 })
      })
    )
    const err = await get('wallet/', { auth: false }).catch((e) => e)
    expect(sent).toBeTruthy()
    expect(err.requestId).toBe(sent)
  })

  it('maps every documented code to a friendly message', () => {
    const codes = [
      'insufficient_funds',
      'daily_limit_exceeded',
      'max_balance_exceeded',
      'per_transaction_limit_exceeded',
      'recipient_not_found',
      'cannot_send_to_self',
      'wallet_frozen',
      'quote_expired',
      'rate_limited',
      'provider_unavailable',
      'request_in_progress',
      'validation_error',
      'forbidden',
      'not_found',
    ]
    for (const code of codes) {
      const msg = getErrorMessage({ status: 400, code, extra: {}, serverMessage: 'RAW SERVER TEXT' })
      expect(msg).toBeTruthy()
      expect(msg).not.toContain('RAW SERVER TEXT')
    }
    expect(getErrorMessage({ status: 429, code: 'rate_limited', retryAfter: 42 })).toContain('42 seconds')
  })
})

describe('classification', () => {
  it('network failure on GET is network_error, not unknown outcome', async () => {
    server.use(http.get(`${BASE}/wallet/`, () => HttpResponse.error()))
    const err = await get('wallet/', { retries: 0 }).catch((e) => e)
    expect(err).toMatchObject({ code: 'network_error', isUnknownOutcome: false })
  })

  it('network failure on POST is flagged as unknown outcome and never auto-retried', async () => {
    let calls = 0
    server.use(
      http.post(`${BASE}/transfers/`, () => {
        calls++
        return HttpResponse.error()
      })
    )
    const err = await post('transfers/', {}, { idempotencyKey: 'k1' }).catch((e) => e)
    expect(err).toMatchObject({ code: 'network_error', isUnknownOutcome: true })
    expect(err.message).toMatch(/could not confirm/i)
    expect(calls).toBe(1)
  })

  it('timeout is classified as timeout (unknown outcome for POST)', async () => {
    server.use(
      http.post(`${BASE}/transfers/`, async () => {
        await delay(300)
        return HttpResponse.json({})
      })
    )
    const err = await post('transfers/', {}, { timeout: 30 }).catch((e) => e)
    expect(err).toMatchObject({ code: 'timeout', isUnknownOutcome: true })
  })

  it('a caller abort is rethrown as an AbortError, not a network error', async () => {
    server.use(
      http.get(`${BASE}/wallet/`, async () => {
        await delay(300)
        return HttpResponse.json({})
      })
    )
    const c = new AbortController()
    const p = get('wallet/', { signal: c.signal, retries: 0 }).catch((e) => e)
    c.abort()
    expect((await p).name).toBe('AbortError')
  })

  it('5xx never shows raw server text and includes the request id', async () => {
    server.use(
      http.get(`${BASE}/wallet/`, () =>
        HttpResponse.json(
          { error: { code: 'server_error', message: 'Traceback: secret stack' } },
          { status: 500, headers: { 'X-Request-ID': 'abc123' } }
        )
      )
    )
    const err = await get('wallet/', { retries: 0 }).catch((e) => e)
    expect(err.message).not.toContain('Traceback')
    expect(err.message).toContain('abc123')
  })

  it('the Idempotency-Key header is sent and Idempotent-Replay is exposed', async () => {
    let key
    server.use(
      http.post(`${BASE}/transfers/`, ({ request }) => {
        key = request.headers.get('idempotency-key')
        return HttpResponse.json({ reference: 'R1' }, { headers: { 'Idempotent-Replay': 'true' } })
      })
    )
    const out = await post('transfers/', {}, { idempotencyKey: 'abc', withMeta: true })
    expect(key).toBe('abc')
    expect(out.replayed).toBe(true)
    expect(out.data).toEqual({ reference: 'R1' })
  })
})

describe('retries and caching', () => {
  it('retries idempotent GETs at most twice (3 attempts) on 503', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/banks/`, () => {
        calls++
        return HttpResponse.json({}, { status: 503 })
      })
    )
    await expect(get('banks/')).rejects.toMatchObject({ status: 503 })
    expect(calls).toBe(3)
  })

  it('succeeds when a retry succeeds', async () => {
    let calls = 0
    server.use(http.get(`${BASE}/banks/`, () => (++calls < 2 ? HttpResponse.error() : HttpResponse.json([{ code: '058' }]))))
    await expect(get('banks/')).resolves.toEqual([{ code: '058' }])
  })

  it('does not retry 4xx', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/banks/`, () => {
        calls++
        return HttpResponse.json({}, { status: 404 })
      })
    )
    await get('banks/').catch(() => null)
    expect(calls).toBe(1)
  })

  it('uses ETag / If-None-Match and returns cached data on 304', async () => {
    let seen = null
    server.use(
      http.get(`${BASE}/banks/`, ({ request }) => {
        seen = request.headers.get('if-none-match')
        return seen === '"v1"'
          ? new HttpResponse(null, { status: 304 })
          : HttpResponse.json([{ code: '058' }], { headers: { ETag: '"v1"' } })
      })
    )
    const first = await get('banks/')
    const second = await get('banks/')
    expect(seen).toBe('"v1"')
    expect(second).toEqual(first)
  })

  it('serialises query params and skips empty values', async () => {
    let url
    server.use(
      http.get(`${BASE}/transactions/`, ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({ results: [] })
      })
    )
    await get('transactions/', { params: { status: 'failed', q: '', cursor: null, limit: 20 } })
    expect(url.search).toBe('?status=failed&limit=20')
  })
})

describe('parseRetryAfter', () => {
  it('handles seconds, HTTP dates and garbage', () => {
    expect(parseRetryAfter('30')).toBe(30)
    expect(parseRetryAfter('0')).toBe(0)
    expect(parseRetryAfter(null)).toBeNull()
    expect(parseRetryAfter('nonsense')).toBeNull()
    const now = Date.parse('2026-01-01T00:00:00Z')
    expect(parseRetryAfter('Thu, 01 Jan 2026 00:01:00 GMT', now)).toBe(60)
  })
})

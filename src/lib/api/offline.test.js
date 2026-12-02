// @vitest-environment node
// Offline guard in the API client: writes are refused before any request is made; reads are untouched.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import { ApiError, clearSession, configureClient, get, post } from './index.js'
import { isServiceUnavailable, resetServiceStatus } from './serviceStatus.js'

const BASE = 'http://localhost:5173/api/v1'

beforeEach(() => {
  clearSession()
  configureClient({ baseUrl: BASE, retryBaseMs: 0 })
})
afterEach(() => {
  vi.unstubAllGlobals()
  resetServiceStatus()
})

describe('offline writes', () => {
  it('refuses a POST without sending it, and marks it as definitely not processed', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    let sent = false
    server.use(http.post(`${BASE}/transfers/`, () => { sent = true; return HttpResponse.json({}) }))
    const err = await post('transfers/', { amount_kobo: 100 }).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.code).toBe('offline')
    expect(err.isUnknownOutcome).toBe(false) // nothing left the device: safe to retry later
    expect(sent).toBe(false)
  })

  it('still allows reads (the browser may serve them from cache) and writes once back online', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    server.use(http.get(`${BASE}/wallet/`, () => HttpResponse.json({ balance_kobo: 5 })))
    await expect(get('wallet/')).resolves.toEqual({ balance_kobo: 5 })

    vi.stubGlobal('navigator', { onLine: true })
    server.use(http.post(`${BASE}/transfers/`, () => HttpResponse.json({ ok: true })))
    await expect(post('transfers/', {})).resolves.toEqual({ ok: true })
  })

  it('a missing navigator.onLine (Node, old browsers) is treated as online', async () => {
    vi.stubGlobal('navigator', {})
    server.use(http.post(`${BASE}/transfers/`, () => HttpResponse.json({ ok: true })))
    await expect(post('transfers/', {})).resolves.toEqual({ ok: true })
  })
})

describe('503 feeds the service-status store', () => {
  it('a 503 response raises it; the endpoint recovering clears it', async () => {
    server.use(http.get(`${BASE}/banks/health/`, () => new HttpResponse(null, { status: 503 })))
    await get('banks/health/', { retries: 0 }).catch(() => {})
    expect(isServiceUnavailable()).toBe(true)

    server.use(http.get(`${BASE}/banks/health/`, () => HttpResponse.json({ ok: true })))
    await get('banks/health/')
    expect(isServiceUnavailable()).toBe(false)
  })
})

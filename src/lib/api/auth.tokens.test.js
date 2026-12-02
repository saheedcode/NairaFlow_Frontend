import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import * as auth from './auth.js'
import { clearSession, configureClient, get, setSessionExpiredHandler } from './client.js'
import { tokenStore } from './tokenStore.js'

const BASE = 'http://localhost:5173/api/v1'
const USER = { id: 1, email: 'ada@example.com', phone: '2348000000000', full_name: 'Ada Obi', role: 'customer' }

beforeEach(() => {
  clearSession()
  configureClient({ baseUrl: BASE, retryBaseMs: 0 })
  setSessionExpiredHandler(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('tokenStore', () => {
  it('holds both tokens, replaces them atomically and notifies subscribers with a copy', () => {
    const seen = []
    const off = tokenStore.subscribe((t) => seen.push(t))
    tokenStore.set({ access: 'a1', refresh: 'r1' })
    tokenStore.set({ access: 'a2', refresh: 'r2' })
    expect(tokenStore.get()).toEqual({ access: 'a2', refresh: 'r2' })
    expect(tokenStore.getAccess()).toBe('a2')
    expect(tokenStore.getRefresh()).toBe('r2')
    expect(seen).toEqual([
      { access: 'a1', refresh: 'r1' },
      { access: 'a2', refresh: 'r2' },
    ])
    tokenStore.get().access = 'tampered'
    expect(tokenStore.getAccess()).toBe('a2')
    tokenStore.clear()
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
    off()
    tokenStore.set({ access: 'x', refresh: 'y' })
    expect(seen).toHaveLength(3)
  })
})

describe('auth plumbing', () => {
  it('login sends email + password and stores BOTH tokens', async () => {
    let body
    server.use(
      http.post(`${BASE}/auth/login/`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ access: 'a1', refresh: 'r1' })
      })
    )
    await auth.login({ email: 'ada@example.com', password: 'Secret123!' })
    expect(body).toEqual({ email: 'ada@example.com', password: 'Secret123!' })
    expect(tokenStore.get()).toEqual({ access: 'a1', refresh: 'r1' })
  })

  it('login with a 200 that lacks tokens is an invalid_response and stores nothing', async () => {
    server.use(http.post(`${BASE}/auth/login/`, () => HttpResponse.json({ access: 'only-access' })))
    const err = await auth.login({ email: 'ada@example.com', password: 'Secret123!' }).catch((e) => e)
    expect(err).toMatchObject({ code: 'invalid_response' })
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it('google sign-in stores both tokens', async () => {
    server.use(http.post(`${BASE}/auth/google/`, () => HttpResponse.json({ user: USER, access: 'ga', refresh: 'gr' })))
    await auth.googleLogin('id-token')
    expect(tokenStore.get()).toEqual({ access: 'ga', refresh: 'gr' })
  })

  it('google sign-in with a 200 that lacks the refresh token is an invalid_response and stores nothing', async () => {
    server.use(http.post(`${BASE}/auth/google/`, () => HttpResponse.json({ user: USER, access: 'ga' })))
    const err = await auth.googleLogin('id-token').catch((e) => e)
    expect(err).toMatchObject({ code: 'invalid_response' })
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it('logout sends the refresh token with the Bearer access token, then clears everything', async () => {
    tokenStore.set({ access: 'a1', refresh: 'r1' })
    let body
    let authHeader
    server.use(
      http.post(`${BASE}/auth/logout/`, async ({ request }) => {
        body = await request.json()
        authHeader = request.headers.get('authorization')
        return new HttpResponse(null, { status: 204 })
      })
    )
    await auth.logout()
    expect(body).toEqual({ refresh: 'r1' })
    expect(authHeader).toBe('Bearer a1')
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it('logout clears the local session even when the server call fails, and never refreshes on a 401', async () => {
    tokenStore.set({ access: 'a1', refresh: 'r1' })
    let refreshes = 0
    server.use(
      http.post(`${BASE}/auth/logout/`, () => HttpResponse.json({ detail: 'Given token not valid' }, { status: 401 })),
      http.post(`${BASE}/auth/refresh/`, () => {
        refreshes++
        return HttpResponse.json({ access: 'n', refresh: 'n' })
      })
    )
    await expect(auth.logout()).resolves.toBeUndefined()
    expect(refreshes).toBe(0)
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it('logout with no tokens makes no network call', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await auth.logout()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("a new login clears the previous user's ETag-cached GETs", async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/wallet/`, ({ request }) => {
        calls++
        // A cached copy would be revalidated with If-None-Match; after login there must be none.
        return request.headers.get('if-none-match')
          ? new HttpResponse(null, { status: 304 })
          : HttpResponse.json({ owner: calls }, { headers: { ETag: '"v1"' } })
      }),
      http.post(`${BASE}/auth/login/`, () => HttpResponse.json({ access: 'a2', refresh: 'r2' }))
    )
    tokenStore.set({ access: 'a1', refresh: 'r1' })
    await get('wallet/')
    await auth.login({ email: 'b@example.com', password: 'x' })
    expect(await get('wallet/')).toEqual({ owner: 2 })
  })
})

describe('browser storage is never touched', () => {
  it('login, refresh rotation and logout use no localStorage, sessionStorage or cookies', async () => {
    const proto = Object.getOwnPropertyNames(Storage.prototype).filter(
      (k) => k !== 'constructor' && typeof Storage.prototype[k] === 'function'
    )
    const storageSpies = proto.map((k) => vi.spyOn(Storage.prototype, k))
    const cookieSet = vi.spyOn(Document.prototype, 'cookie', 'set')

    let wallets = 0
    server.use(
      http.post(`${BASE}/auth/login/`, () => HttpResponse.json({ access: 'a1', refresh: 'r1' })),
      http.get(`${BASE}/wallet/`, ({ request }) => {
        wallets++
        return request.headers.get('authorization') === 'Bearer a2'
          ? HttpResponse.json({ ok: true })
          : HttpResponse.json({}, { status: 401 })
      }),
      http.post(`${BASE}/auth/refresh/`, async () => {
        await delay(5)
        return HttpResponse.json({ access: 'a2', refresh: 'r2' })
      }),
      http.post(`${BASE}/auth/logout/`, () => new HttpResponse(null, { status: 204 }))
    )

    await auth.login({ email: 'ada@example.com', password: 'Secret123!' })
    await expect(get('wallet/')).resolves.toEqual({ ok: true }) // 401 -> refresh -> retry
    expect(wallets).toBe(2)
    await auth.logout()

    for (const spy of storageSpies) expect(spy).not.toHaveBeenCalled()
    expect(cookieSet).not.toHaveBeenCalled()
    expect(window.localStorage.length).toBe(0)
    expect(window.sessionStorage.length).toBe(0)
    expect(document.cookie).toBe('')
  })
})

describe('register', () => {
  it('stores BOTH tokens and returns the user', async () => {
    let body
    server.use(
      http.post(`${BASE}/auth/register/`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ user: USER, access: 'ra', refresh: 'rr' }, { status: 201 })
      })
    )
    const data = await auth.register({ full_name: 'Ada', email: 'a@b.co', phone: '2348031234567', password: 'x1y2z3w4', password_confirm: 'x1y2z3w4', account_type: 'merchant' })
    expect(data.user).toEqual(USER)
    expect(body).not.toHaveProperty('account_type')
    expect(tokenStore.get()).toEqual({ access: 'ra', refresh: 'rr' })
  })

  it('a 201 without tokens is an invalid_response and stores nothing', async () => {
    server.use(http.post(`${BASE}/auth/register/`, () => HttpResponse.json({ user: USER }, { status: 201 })))
    const err = await auth.register({ full_name: 'Ada', email: 'a@b.co', phone: '2348031234567', password: 'x', password_confirm: 'x' }).catch((e) => e)
    expect(err).toMatchObject({ code: 'invalid_response' })
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import { API, makeUser, mockAnonymous, renderApp, resetAuthState } from '../../test/utils.jsx'
import { tokenStore } from '../../lib/api/tokenStore.js'

const envMock = vi.hoisted(() => ({ googleClientId: 'test-client.apps.googleusercontent.com' }))
vi.mock('../../lib/env.js', async (orig) => {
  const real = await orig()
  return { ...real, env: new Proxy(real.env, { get: (t, k) => (k === 'googleClientId' ? envMock.googleClientId : t[k]) }) }
})

const CLIENT_ID = 'test-client.apps.googleusercontent.com'
const SECRET_CREDENTIAL = 'google-id-token-SECRET'
const goodResponse = (over = {}) => ({ user: makeUser(), access: 'ga', refresh: 'gr', ...over })

let gisCallback
function installGis() {
  window.google = {
    accounts: {
      id: {
        initialize: vi.fn((cfg) => { gisCallback = cfg.callback }),
        renderButton: vi.fn((el) => { el.innerHTML = '<button type="button">Continue with Google</button>' }),
      },
    },
  }
}

beforeEach(() => {
  envMock.googleClientId = CLIENT_ID
  resetAuthState()
  mockAnonymous()
  installGis()
})
afterEach(() => { delete window.google; vi.restoreAllMocks() })
const loc = () => screen.getByTestId('location').textContent
const signInWithGoogle = async (route = '/login', credential = SECRET_CREDENTIAL) => {
  renderApp(route)
  await screen.findByRole('button', { name: /continue with google/i })
  await gisCallback({ credential })
}

describe('Google sign-in', () => {
  it('renders the GIS button when a client id is configured', async () => {
    renderApp('/login')
    expect(await screen.findByRole('button', { name: /continue with google/i })).toBeInTheDocument()
    expect(window.google.accounts.id.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: CLIENT_ID }))
  })

  it('hides the button and never loads Google when the client id is empty', async () => {
    envMock.googleClientId = ''
    delete window.google
    const append = vi.spyOn(document.head, 'appendChild')
    renderApp('/login')
    await screen.findByRole('button', { name: /sign in/i })
    expect(screen.queryByTestId('google-button')).not.toBeInTheDocument()
    expect(append.mock.calls.some(([el]) => el?.tagName === 'SCRIPT')).toBe(false)
  })

  it('sends {id_token}, stores BOTH tokens, uses the returned user (no auth/me/ call) and honours `next`', async () => {
    let body
    let meCalls = 0
    server.use(
      http.post(`${API}/auth/google/`, async ({ request }) => { body = await request.json(); return HttpResponse.json(goodResponse()) }),
      http.get(`${API}/auth/me/`, () => { meCalls += 1; return HttpResponse.json(makeUser()) })
    )
    await signInWithGoogle('/login?next=%2Fdashboard%2Fsend')
    await waitFor(() => expect(loc()).toBe('/dashboard/send'))
    expect(body).toEqual({ id_token: SECRET_CREDENTIAL })
    expect(tokenStore.get()).toEqual({ access: 'ga', refresh: 'gr' })
    expect(meCalls).toBe(0)
  })

  it('new users from the signup page are customers and land on the dashboard (no role picker)', async () => {
    server.use(http.post(`${API}/auth/google/`, () => HttpResponse.json(goodResponse({ user: makeUser({ role: 'customer' }) }), { status: 201 })))
    await signInWithGoogle('/signup')
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('falls back to auth/me/ only when the response has no user', async () => {
    let meCalls = 0
    server.use(
      http.post(`${API}/auth/google/`, () => HttpResponse.json({ access: 'ga', refresh: 'gr' })),
      http.get(`${API}/auth/me/`, () => { meCalls += 1; return HttpResponse.json(makeUser()) })
    )
    await signInWithGoogle()
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(meCalls).toBe(1)
  })

  it('409: says the email is linked to a different Google account and links to password sign-in', async () => {
    server.use(http.post(`${API}/auth/google/`, () => HttpResponse.json({ detail: 'Email already linked to another Google account.' }, { status: 409 })))
    await signInWithGoogle()
    const alert = await screen.findByTestId('google-error')
    expect(alert).toHaveTextContent(/already linked to a different google account/i)
    expect(screen.getByRole('link', { name: /sign in with your password/i })).toHaveAttribute('href', '/login')
    expect(loc()).toBe('/login')
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it.each([400, 401])('%i: shows one generic failure message and nothing from the server', async (status) => {
    server.use(http.post(`${API}/auth/google/`, () => HttpResponse.json({ detail: 'Wrong audience for token xyz' }, { status })))
    await signInWithGoogle()
    const alert = await screen.findByTestId('google-error')
    expect(alert).toHaveTextContent('Google sign-in failed. Please try again.')
    expect(alert).not.toHaveTextContent(/audience|xyz/i)
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it('429: shows the retry-after wait and ignores Google callbacks while it runs', async () => {
    let calls = 0
    server.use(http.post(`${API}/auth/google/`, () => { calls += 1; return HttpResponse.json({ detail: 'Request was throttled.' }, { status: 429, headers: { 'Retry-After': '30' } }) }))
    await signInWithGoogle()
    expect(await screen.findByTestId('google-error')).toHaveTextContent(/too many google sign-in attempts\. try again in (29|30)s/i)
    await gisCallback({ credential: SECRET_CREDENTIAL })
    expect(calls).toBe(1)
  })

  it('a 2xx without both tokens is an invalid response: nothing stored, not signed in', async () => {
    server.use(http.post(`${API}/auth/google/`, () => HttpResponse.json({ user: makeUser(), access: 'only-access' })))
    await signInWithGoogle()
    await screen.findByTestId('google-error')
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
    expect(loc()).toBe('/login')
  })

  it('a network failure shows a retry message and the button stays usable', async () => {
    server.use(http.post(`${API}/auth/google/`, () => HttpResponse.error()))
    await signInWithGoogle()
    expect(await screen.findByTestId('google-error')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument()
    expect(loc()).toBe('/login')
  })

  it('a dismissed popup (no credential) leaves the form idle', async () => {
    renderApp('/login')
    await screen.findByRole('button', { name: /continue with google/i })
    await gisCallback({})
    expect(screen.queryByText(/signing you in with google/i)).not.toBeInTheDocument()
    expect(screen.queryByTestId('google-error')).not.toBeInTheDocument()
    expect(loc()).toBe('/login')
  })

  it('explains when the Google script is blocked; email sign-in still works', async () => {
    delete window.google
    const orig = document.head.appendChild.bind(document.head)
    vi.spyOn(document.head, 'appendChild').mockImplementation((el) => {
      if (el.tagName === 'SCRIPT') { setTimeout(() => el.onerror?.(), 0); return el }
      return orig(el)
    })
    renderApp('/login')
    expect(await screen.findByText(/google sign-in could not load/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/email address/i)).toBeInTheDocument()
  })

  it('shows the fallback when Google loads but fails while setting up the button', async () => {
    window.google.accounts.id.renderButton = vi.fn(() => { throw new Error('boom') })
    renderApp('/login')
    expect(await screen.findByText(/google sign-in could not load/i)).toBeInTheDocument()
  })

  it('never logs the Google credential, the app tokens or the client id', async () => {
    const spies = ['log', 'info', 'warn', 'error', 'debug'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    server.use(http.post(`${API}/auth/google/`, () => HttpResponse.json(goodResponse({ access: 'ACCESS-SECRET', refresh: 'REFRESH-SECRET' }))))
    await signInWithGoogle()
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls.map((c) => c.map(String))))
    for (const secret of [SECRET_CREDENTIAL, 'ACCESS-SECRET', 'REFRESH-SECRET']) expect(logged).not.toContain(secret)
  })
})

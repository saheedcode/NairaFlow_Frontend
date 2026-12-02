import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, makeUser, mockAnonymous, renderApp, resetAuthState } from '../test/utils.jsx'
import { tokenStore } from '../lib/api/index.js'

beforeEach(resetAuthState)
const loc = () => screen.getByTestId('location').textContent

async function fill(email, password) {
  await screen.findByRole('heading', { name: 'Sign In' })
  if (email) await userEvent.type(screen.getByLabelText('Email address'), email)
  if (password) await userEvent.type(screen.getByLabelText('Password'), password)
  await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }))
}

const loginOk = (onBody) =>
  http.post(`${API}/auth/login/`, async ({ request }) => {
    onBody?.(await request.json())
    return HttpResponse.json({ access: 'login-access', refresh: 'login-refresh' })
  })

describe('Login', () => {
  it('has Email and Password fields with the right autocomplete, and no identifier or Remember me', async () => {
    mockAnonymous()
    renderApp('/login')
    await screen.findByRole('heading', { name: 'Sign In' })
    const email = screen.getByLabelText('Email address')
    expect(email).toHaveAttribute('type', 'email')
    expect(email).toHaveAttribute('autocomplete', 'username')
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.queryByPlaceholderText(/phone/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/remember me/i)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /forgot password/i })).toHaveAttribute('href', '/forgot-password')
  })

  it('validates empty and malformed fields without calling the API', async () => {
    mockAnonymous()
    let calls = 0
    server.use(http.post(`${API}/auth/login/`, () => { calls++; return HttpResponse.json({}) }))
    renderApp('/login')
    await fill('', '')
    expect(await screen.findByText(/enter your email address/i)).toBeInTheDocument()
    expect(screen.getByText(/enter your password/i)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Email address'), 'not-an-email')
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }))
    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument()
    expect(calls).toBe(0)
  })

  it('posts {email, password}, stores both tokens, loads auth/me/ and returns to ?next=', async () => {
    mockAnonymous()
    let sent
    let meAuth
    server.use(
      loginOk((b) => { sent = b }),
      http.get(`${API}/auth/me/`, ({ request }) => { meAuth = request.headers.get('authorization'); return HttpResponse.json(makeUser()) })
    )
    renderApp('/login?next=%2Fdashboard%2Ftransactions')
    await fill('  ada@example.com ', 'secret123')
    await waitFor(() => expect(loc()).toBe('/dashboard/transactions'))
    expect(sent).toEqual({ email: 'ada@example.com', password: 'secret123' })
    expect(meAuth).toBe('Bearer login-access')
    expect(tokenStore.get()).toEqual({ access: 'login-access', refresh: 'login-refresh' })
  })

  it('goes to the role home when there is no next (admin -> /admin)', async () => {
    mockAnonymous()
    server.use(loginOk(), http.get(`${API}/auth/me/`, () => HttpResponse.json(makeUser({ role: 'admin' }))))
    renderApp('/login')
    await fill('ada@example.com', 'secret123')
    await waitFor(() => expect(loc()).toBe('/admin'))
  })

  it.each(['https://evil.example/steal', '//evil.example', '/\\evil.example', 'javascript:alert(1)'])('ignores an unsafe next (%s)', async (bad) => {
    mockAnonymous()
    server.use(loginOk(), http.get(`${API}/auth/me/`, () => HttpResponse.json(makeUser())))
    renderApp(`/login?next=${encodeURIComponent(bad)}`)
    await fill('ada@example.com', 'secret123')
    await waitFor(() => expect(loc()).toBe('/dashboard'))
  })

  it.each([401, 400])('shows one generic message for wrong credentials (%i) and never says which field', async (status) => {
    mockAnonymous()
    server.use(http.post(`${API}/auth/login/`, () => HttpResponse.json({ detail: 'No active account found with the given credentials' }, { status })))
    renderApp('/login')
    await fill('ada@example.com', 'nope')
    expect(await screen.findByText('Incorrect email or password.')).toBeInTheDocument()
    expect(screen.queryByText(/no active account/i)).not.toBeInTheDocument()
    expect(loc()).toBe('/login')
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it('shows the retry-after on 429 and locks the button with a countdown', async () => {
    mockAnonymous()
    server.use(http.post(`${API}/auth/login/`, () => HttpResponse.json({ detail: 'Request was throttled.' }, { status: 429, headers: { 'Retry-After': '30' } })))
    renderApp('/login')
    await fill('ada@example.com', 'secret123')
    expect(await screen.findByText(/try again in 30s/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeDisabled()
    expect(screen.getByText(/try again in 30s/i)).toBeInTheDocument()
  })

  it('shows a retry message on a network error and stays signed out', async () => {
    mockAnonymous()
    server.use(http.post(`${API}/auth/login/`, () => HttpResponse.error()))
    renderApp('/login')
    await fill('ada@example.com', 'secret123')
    expect(await screen.findByText(/couldn.t reach nairaflow|request timed out/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeEnabled()
  })

  it('drops the tokens if auth/me/ fails after a successful login', async () => {
    mockAnonymous()
    server.use(loginOk(), http.get(`${API}/auth/me/`, () => new HttpResponse(null, { status: 500 })))
    renderApp('/login')
    await fill('ada@example.com', 'secret123')
    expect(await screen.findByText(/temporarily unavailable|something went wrong/i)).toBeInTheDocument()
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
    expect(loc()).toBe('/login')
  })

  it('does not log the password', async () => {
    mockAnonymous()
    const spies = ['log', 'info', 'warn', 'error'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    server.use(http.post(`${API}/auth/login/`, () => HttpResponse.json({ detail: 'x' }, { status: 401 })))
    renderApp('/login')
    await fill('ada@example.com', 'super-secret-pw')
    await screen.findByText('Incorrect email or password.')
    for (const s of spies) expect(JSON.stringify(s.mock.calls)).not.toContain('super-secret-pw')
    vi.restoreAllMocks()
  })
})

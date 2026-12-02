import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, envelope, makeUser, mockAnonymous, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'
import { tokenStore } from '../lib/api/tokenStore.js'
import { get } from '../lib/api/client.js'

beforeEach(resetAuthState)
const loc = () => screen.getByTestId('location').textContent

describe('silent refresh on first load', () => {
  it('shows a splash (no logged-out flash), then the dashboard with the real user', async () => {
    mockSession(makeUser({ full_name: 'Ada Obi' }))
    renderApp('/dashboard')
    expect(screen.getByText(/loading your account/i)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /sign in/i })).not.toBeInTheDocument()
    expect(await screen.findByText(/Ada Obi!/)).toBeInTheDocument()
    expect(loc()).toBe('/dashboard')
    expect(tokenStore.getAccess()).toBe('access-token')
    expect(tokenStore.getRefresh()).toBe('refresh-token-2')
  })

  it('a cold load (fresh module state, no refresh token) is anonymous at once: no splash, no network call', async () => {
    mockAnonymous()
    let calls = 0
    server.use(
      http.post(`${API}/auth/refresh/`, () => { calls++; return HttpResponse.json({}, { status: 401 }) }),
      http.get(`${API}/auth/me/`, () => { calls++; return HttpResponse.json(makeUser()) })
    )
    renderApp('/dashboard')
    expect(screen.queryByText(/loading your account/i)).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument()
    expect(calls).toBe(0)
  })

  it('shows a calm "please sign in again" (not an error) when redirected from a protected page', async () => {
    mockAnonymous()
    renderApp('/dashboard/transactions')
    expect(await screen.findByTestId('sign-in-again')).toHaveTextContent(/please sign in again/i)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('sends anonymous visitors to /login with ?next=', async () => {
    mockAnonymous()
    renderApp('/dashboard/transactions')
    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(loc()).toBe('/login?next=%2Fdashboard%2Ftransactions')
  })

  it('does not log the user out on a network blip: offers Retry instead', async () => {
    tokenStore.set({ access: null, refresh: 'seed-refresh' }) // a refresh token is held, so the bootstrap does try the network
    server.use(http.post(`${API}/auth/refresh/`, () => HttpResponse.error()))
    renderApp('/dashboard')
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(loc()).toBe('/dashboard')
    mockSession()
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText(/Ada Obi!/)).toBeInTheDocument()
  })
})

describe('route guards', () => {
  it('GuestRoute sends a signed-in user away from /login (to ?next= when safe)', async () => {
    mockSession()
    renderApp('/login?next=%2Fdashboard%2Fsend')
    await waitFor(() => expect(loc()).toBe('/dashboard/send'))
  })

  it('ignores an unsafe ?next= and uses the role home', async () => {
    mockSession()
    renderApp('/login?next=https%3A%2F%2Fevil.com')
    await waitFor(() => expect(loc()).toBe('/dashboard'))
  })

  it('AdminRoute: customer gets the 403 page', async () => {
    mockSession(makeUser({ role: 'customer' }))
    renderApp('/admin')
    expect(await screen.findByRole('heading', { name: /don't have access/i })).toBeInTheDocument()
  })

  it('AdminRoute: admin gets in', async () => {
    mockSession(makeUser({ role: 'admin' }))
    renderApp('/admin')
    expect(await screen.findByRole('heading', { name: 'Admin' })).toBeInTheDocument()
  })

  it('AdminRoute: anonymous goes to login', async () => {
    mockAnonymous()
    renderApp('/admin')
    await screen.findByRole('heading', { name: 'Sign In' })
    expect(loc()).toBe('/login?next=%2Fadmin')
  })

  it('cashiers are redirected from the customer dashboard to /staff', async () => {
    mockSession(makeUser({ role: 'cashier' }))
    renderApp('/dashboard')
    expect(await screen.findByRole('heading', { name: /your tools are not available yet/i })).toBeInTheDocument()
    expect(loc()).toBe('/staff')
  })

  it('non-staff roles cannot open /staff', async () => {
    mockSession(makeUser({ role: 'merchant' }))
    renderApp('/staff')
    await waitFor(() => expect(loc()).toBe('/dashboard'))
  })
})

describe('logout', () => {
  it('calls the endpoint, clears the token and the query cache, and lands on /login', async () => {
    mockSession()
    let called = false
    server.use(
      http.post(`${API}/auth/logout/`, () => {
        called = true
        return HttpResponse.json({})
      })
    )
    const { queryClient } = renderApp('/dashboard')
    await screen.findByText(/Ada Obi!/)
    queryClient.setQueryData(['nf', 'wallet'], { balance_kobo: 100 })

    await userEvent.click(screen.getByRole('button', { name: /account menu/i }))
    await userEvent.click(screen.getByRole('menuitem', { name: /log out/i }))

    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(called).toBe(true)
    expect(tokenStore.getAccess()).toBeNull()
    expect(queryClient.getQueryData(['nf', 'wallet'])).toBeUndefined()
    expect(loc()).toBe('/login')
  })

  it('sends the refresh token in the logout body and clears the ETag cache', async () => {
    mockSession()
    let body
    server.use(http.post(`${API}/auth/logout/`, async ({ request }) => { body = await request.json(); return new HttpResponse(null, { status: 204 }) }))
    renderApp('/dashboard')
    await screen.findByText(/Ada Obi!/)
    await userEvent.click(screen.getByRole('button', { name: /account menu/i }))
    await userEvent.click(screen.getByRole('menuitem', { name: /log out/i }))
    await screen.findByRole('heading', { name: 'Sign In' })
    expect(body).toEqual({ refresh: 'refresh-token-2' })
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it.skipIf(typeof BroadcastChannel === 'undefined')('signs this tab out when another tab logs out', async () => {
    mockSession()
    renderApp('/dashboard')
    await screen.findByText(/Ada Obi!/)
    const other = new BroadcastChannel('nairaflow-auth')
    other.postMessage('logout')
    other.close()
    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(tokenStore.getRefresh()).toBeNull()
  })

  it('still logs out locally when the server call fails', async () => {
    mockSession()
    server.use(http.post(`${API}/auth/logout/`, () => HttpResponse.error()))
    renderApp('/dashboard')
    await screen.findByText(/Ada Obi!/)
    await userEvent.click(screen.getByRole('button', { name: /account menu/i }))
    await userEvent.click(screen.getByRole('menuitem', { name: /log out/i }))
    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(tokenStore.getAccess()).toBeNull()
  })
})

describe('session expiry during use', () => {
  it('shows the modal and, on confirm, goes to /login?next=<current route>', async () => {
    mockSession()
    renderApp('/dashboard/transactions')
    await screen.findByRole('heading', { name: /transactions/i })
    // The session dies: the API returns 401 and the refresh cookie is no longer valid.
    server.use(
      http.get(`${API}/wallet/`, () => HttpResponse.json(envelope('unauthorized', 'expired'), { status: 401 })),
      http.post(`${API}/auth/refresh/`, () => HttpResponse.json({ detail: 'Token is invalid or expired' }, { status: 401 }))
    )
    await get('wallet/').catch(() => {})
    const dialog = await screen.findByRole('alertdialog', { name: /session has expired/i })
    expect(dialog).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /sign in again/i }))
    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
    expect(loc()).toBe('/login?next=%2Fdashboard%2Ftransactions')
  })
})

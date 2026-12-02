import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, makeUser, mockAnonymous, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import { ApiError } from '../lib/api/errors.js'

beforeEach(resetAuthState)
const loc = () => screen.getByTestId('location').textContent
const forbiddenHeading = () => screen.findByRole('heading', { name: /don't have access to this page/i })

describe('landing per role (signed-in user opening /login)', () => {
  it.each([
    ['customer', '/dashboard'], ['merchant', '/dashboard'], ['agent', '/dashboard'], ['admin', '/admin'],
    ['compliance', '/compliance'], ['ops', '/staff'], ['support', '/staff'], ['cashier', '/staff'],
  ])('%s -> %s', async (role, path) => {
    mockSession(makeUser({ role }))
    renderApp('/login')
    await waitFor(() => expect(loc()).toBe(path))
  })

  it('an unknown role lands on /dashboard and is never treated as admin', async () => {
    mockSession(makeUser({ role: 'wizard' }))
    renderApp('/login')
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(await screen.findByText(/this dashboard is for wallet accounts/i)).toBeInTheDocument()
  })

  it('an unknown role gets the 403 page on /admin', async () => {
    mockSession(makeUser({ role: 'wizard' }))
    renderApp('/admin')
    await forbiddenHeading()
  })
})

describe('/staff and /compliance', () => {
  it.each(['ops', 'support', 'cashier'])('%s sees the staff notice and no customer money screens', async (role) => {
    mockSession(makeUser({ role }))
    renderApp('/dashboard/send')
    expect(await screen.findByRole('heading', { name: /your tools are not available yet/i })).toBeInTheDocument()
    expect(loc()).toBe('/staff')
    expect(screen.getByRole('button', { name: /log out/i })).toBeInTheDocument()
  })

  it('staff roles never request wallet, KYC or notification data', async () => {
    const hits = []
    server.use(
      http.get(`${API}/wallet/`, () => { hits.push('wallet'); return HttpResponse.json({}) }),
      http.get(`${API}/kyc/status/`, () => { hits.push('kyc'); return HttpResponse.json({}) })
    )
    for (const role of ['ops', 'compliance']) {
      mockSession(makeUser({ role }))
      const { unmount } = renderApp('/dashboard')
      await waitFor(() => expect(loc()).toMatch(/^\/(staff|compliance)$/))
      unmount()
    }
    expect(hits).toEqual([])
  })

  it('compliance is sent away from the customer dashboard to /compliance', async () => {
    mockSession(makeUser({ role: 'compliance' }))
    renderApp('/dashboard')
    expect(await screen.findByRole('heading', { name: /compliance tools/i })).toBeInTheDocument()
    expect(loc()).toBe('/compliance')
  })

  it('/cashier is an old address: it forwards to /staff', async () => {
    mockSession(makeUser({ role: 'cashier' }))
    renderApp('/cashier')
    await waitFor(() => expect(loc()).toBe('/staff'))
  })

  it.each([['customer', '/dashboard'], ['merchant', '/dashboard'], ['admin', '/admin'], ['compliance', '/compliance']])(
    'RoleRoute: %s cannot open /staff and goes home (%s)',
    async (role, home) => {
      mockSession(makeUser({ role }))
      renderApp('/staff')
      await waitFor(() => expect(loc()).toBe(home))
    }
  )

  it('RoleRoute: anonymous goes to login and comes back', async () => {
    mockAnonymous()
    renderApp('/staff')
    await screen.findByRole('heading', { name: 'Sign In' })
    expect(loc()).toBe('/login?next=%2Fstaff')
  })
})

describe('AdminRoute and ComplianceRoute', () => {
  it.each(['customer', 'merchant', 'ops', 'support', 'cashier', 'compliance'])('%s gets the 403 page on /admin', async (role) => {
    mockSession(makeUser({ role }))
    renderApp('/admin')
    await forbiddenHeading()
    expect(loc()).toBe('/admin')
  })

  it.each(['customer', 'merchant', 'admin', 'ops', 'support', 'cashier'])('%s gets the 403 page on /compliance', async (role) => {
    mockSession(makeUser({ role }))
    renderApp('/compliance')
    await forbiddenHeading()
    expect(loc()).toBe('/compliance')
  })

  it('compliance gets in', async () => {
    mockSession(makeUser({ role: 'compliance' }))
    renderApp('/compliance')
    expect(await screen.findByRole('heading', { name: /compliance tools/i })).toBeInTheDocument()
  })

  it('anonymous users on /compliance go to login with next', async () => {
    mockAnonymous()
    renderApp('/compliance')
    await screen.findByRole('heading', { name: 'Sign In' })
    expect(loc()).toBe('/login?next=%2Fcompliance')
  })
})

describe('GuestRoute', () => {
  it('lets anonymous users see /login', async () => {
    mockAnonymous()
    renderApp('/login')
    expect(await screen.findByRole('heading', { name: 'Sign In' })).toBeInTheDocument()
  })
})

describe('403 rendering (no toast loop, no crash)', () => {
  it('ErrorState shows the Forbidden state with no Retry button for a 403', () => {
    render(<ErrorState error={new ApiError({ status: 403, code: 'forbidden' })} onRetry={() => {}} />)
    expect(screen.getByTestId('forbidden-state')).toHaveTextContent(/don't have access/i)
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
  })

  it('ErrorState still offers Retry for other errors', () => {
    render(<ErrorState error={new ApiError({ status: 500, code: 'server_error' })} onRetry={() => {}} />)
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })

  it.each([403, 404])('wallet/ answering %i shows the role\'s unavailable state instead of error tiles', async (status) => {
    mockSession(makeUser({ role: 'agent' }))
    server.use(http.get(`${API}/wallet/`, () => HttpResponse.json({ detail: 'Not allowed' }, { status })))
    renderApp('/dashboard')
    expect(await screen.findByText(/this dashboard is for wallet accounts/i)).toBeInTheDocument()
    expect(screen.queryByText(/couldn't load your balance/i)).not.toBeInTheDocument()
  })
})

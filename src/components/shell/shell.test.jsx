import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lazy } from 'react'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import { API, makeUser, mockAnonymous, mockSession, renderApp, resetAuthState } from '../../test/utils.jsx'
import { ToastProvider } from '../ui/Toast.jsx'
import PublicLayout from '../../routes/PublicLayout.jsx'
import { createQueryClient } from '../../lib/queryClient.js'
import { post } from '../../lib/api/client.js'
import { resetServiceStatus } from '../../lib/api/serviceStatus.js'

beforeEach(() => {
  resetAuthState()
  resetServiceStatus()
})
afterEach(() => {
  vi.restoreAllMocks()
  resetServiceStatus()
})

const loc = () => screen.getByTestId('location').textContent
const mainNav = () => screen.getByRole('navigation', { name: 'Main' })
const navLink = (label) => within(mainNav()).getByRole('link', { name: (name) => name.startsWith(label) })
const queryNavLink = (label) => within(mainNav()).queryByRole('link', { name: (name) => name.startsWith(label) })

async function openAs(role, route = '/dashboard') {
  mockSession(makeUser({ role }))
  const utils = renderApp(route)
  await screen.findByRole('navigation', { name: 'Main' })
  return utils
}

describe('sidebar per role', () => {
  it('customer: mock money screens are available, remaining unsupported features are tagged Soon', async () => {
    await openAs('customer')
    for (const label of ['Dashboard', 'Transactions', 'Send Money', 'Pay Bills', 'Buy Airtime & Data', 'Fund Wallet', 'Notifications', 'Profile', 'Settings & Security', 'Help & Support']) {
      expect(navLink(label)).toBeInTheDocument()
    }
    for (const label of ['Cards Management', 'Loans', 'Notifications', 'My Reports']) {
      expect(navLink(label), label).toHaveTextContent('Soon')
    }
    for (const label of ['Dashboard', 'Transactions', 'Send Money', 'Withdraw to Bank', 'Pay Bills', 'Buy Airtime & Data', 'Fund Wallet', 'Profile', 'Verification', 'Settings & Security', 'Help & Support']) {
      expect(navLink(label), label).not.toHaveTextContent('Soon')
    }
    expect(queryNavLink('Business Tools')).not.toBeInTheDocument()
    expect(queryNavLink('Platform earnings')).not.toBeInTheDocument()
  })

  it('merchant also gets Business Tools and Stores, both tagged Soon', async () => {
    await openAs('merchant')
    expect(navLink('Business Tools')).toHaveTextContent('Soon')
    expect(navLink('Stores')).toHaveTextContent('Soon')
    expect(navLink('Send Money')).toBeInTheDocument()
  })

  it('admin gets the admin sections and none of the customer money screens', async () => {
    await openAs('admin', '/admin')
    expect(navLink('Admin home')).toBeInTheDocument()
    expect(navLink('Platform earnings')).toBeInTheDocument()
    expect(navLink('Audit logs')).toBeInTheDocument()
    expect(queryNavLink('Send Money')).not.toBeInTheDocument()
    expect(queryNavLink('Notifications')).not.toBeInTheDocument()
    expect(navLink('Commission history')).toHaveTextContent('Soon')
    expect(navLink('Platform earnings')).not.toHaveTextContent('Soon')
  })

  it('highlights the active route with aria-current, and Dashboard only on an exact match', async () => {
    await openAs('customer', '/dashboard/transactions')
    expect(navLink('Transactions')).toHaveAttribute('aria-current', 'page')
    expect(navLink('Dashboard')).not.toHaveAttribute('aria-current')
  })

  it('renders exactly one shell (pages wrap themselves in DashboardLayout, which is a pass-through inside the shell)', async () => {
    await openAs('customer')
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(1)
  })

  it('admins and cashiers never request wallet, KYC or notification data', async () => {
    const hits = []
    server.use(
      http.get(`${API}/wallet/`, () => { hits.push('wallet'); return HttpResponse.json({}) }),
      http.get(`${API}/kyc/status/`, () => { hits.push('kyc'); return HttpResponse.json({}) }),
      http.get(`${API}/notifications/`, () => { hits.push('notifications'); return HttpResponse.json({}) })
    )
    await openAs('admin', '/admin')
    await new Promise((r) => setTimeout(r, 100))
    expect(hits).toEqual([])
  })
})

describe('header: disabled bell, KYC tier, no search', () => {
  it('the bell is a disabled button with an explanation: no link, no badge, no notifications request', async () => {
    const hits = []
    server.use(http.get(`${API}/notifications/`, () => { hits.push('notifications'); return HttpResponse.json({ unread_count: 3, results: [] }) }))
    await openAs('customer')
    const bell = screen.getByRole('button', { name: /notifications \(not available yet\)/i })
    expect(bell).toBeDisabled()
    expect(bell).toHaveAttribute('title', expect.stringMatching(/not available yet/i))
    expect(screen.queryByRole('link', { name: /^notifications, \d+ unread/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/unread/i)).not.toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 100))
    expect(hits).toEqual([])
  })

  it('shows the KYC tier chip from kyc/status (sidebar card and account menu)', async () => {
    server.use(http.get(`${API}/kyc/status/`, () => HttpResponse.json({ tier: 2, status: 'approved' })))
    await openAs('customer')
    expect(await screen.findByTestId('tier-card')).toHaveTextContent('KYC Tier 2')
    await userEvent.click(screen.getByRole('button', { name: /account menu/i }))
    expect(within(screen.getByRole('menu')).getByText('KYC Tier 2')).toBeInTheDocument()
  })

  it('has no header search (the Transactions API has no text-search parameter)', async () => {
    await openAs('customer')
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('search')).not.toBeInTheDocument()
  })
})

describe('mobile drawer keyboard behaviour', () => {
  it('is not in the DOM (so not focusable) until opened', async () => {
    await openAs('customer')
    expect(screen.queryByRole('dialog', { name: 'Main menu' })).not.toBeInTheDocument()
  })

  it('moves focus inside, traps Tab both ways, closes on Escape and returns focus to the opener', async () => {
    const user = userEvent.setup()
    await openAs('customer')
    const opener = screen.getByRole('button', { name: 'Open menu' })
    await user.click(opener)

    const dialog = await screen.findByRole('dialog', { name: 'Main menu' })
    expect(dialog).toContainElement(document.activeElement)

    const focusables = [...dialog.querySelectorAll('a[href],button:not([disabled])')]
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    last.focus()
    await user.tab()
    expect(first).toHaveFocus() // wraps forward
    await user.tab({ shift: true })
    expect(last).toHaveFocus() // wraps backward

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Main menu' })).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
    expect(document.body.style.overflow).not.toBe('hidden')
  })

  it('closes after choosing a destination', async () => {
    const user = userEvent.setup()
    await openAs('customer')
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const dialog = await screen.findByRole('dialog', { name: 'Main menu' })
    await user.click(within(dialog).getByRole('link', { name: (n) => n.startsWith('Transactions') }))
    await waitFor(() => expect(loc()).toBe('/dashboard/transactions'))
    expect(screen.queryByRole('dialog', { name: 'Main menu' })).not.toBeInTheDocument()
  })

  it('the close button works', async () => {
    const user = userEvent.setup()
    await openAs('customer')
    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    await user.click(await screen.findByRole('button', { name: 'Close menu' }))
    expect(screen.queryByRole('dialog', { name: 'Main menu' })).not.toBeInTheDocument()
  })
})

describe('account menu keyboard behaviour', () => {
  it('focuses the first item, arrows move, Escape closes and returns focus to the trigger', async () => {
    const user = userEvent.setup()
    await openAs('customer')
    const trigger = screen.getByRole('button', { name: /account menu/i })
    await user.click(trigger)
    const items = screen.getAllByRole('menuitem')
    expect(items[0]).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(items[1]).toHaveFocus()
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(items[items.length - 1]).toHaveFocus() // wraps
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('admins only get Log out (no profile/settings pages exist for them yet)', async () => {
    await openAs('admin', '/admin')
    await userEvent.click(screen.getByRole('button', { name: /account menu/i }))
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent.trim())).toEqual(['Log out'])
  })
})

describe('offline', () => {
  it('shows a banner, announces it, refuses writes with a clear "nothing was sent" error, and recovers', async () => {
    const onLine = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true)
    await openAs('customer')
    expect(screen.queryByTestId('offline-banner')).not.toBeInTheDocument()

    onLine.mockReturnValue(false)
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(await screen.findByTestId('offline-banner')).toHaveTextContent(/you're offline/i)
    await waitFor(() => expect(screen.getByTestId('live-announcer')).toHaveTextContent(/offline/i))

    // The API client refuses writes while offline. Definitely not sent => never "unknown outcome".
    await expect(post('transfers/', { amount_kobo: 100 })).rejects.toMatchObject({
      code: 'offline',
      isUnknownOutcome: false,
      message: expect.stringMatching(/offline/i),
    })

    onLine.mockReturnValue(true)
    act(() => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => expect(screen.queryByTestId('offline-banner')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByTestId('live-announcer')).toHaveTextContent(/back online/i))
  })

  it('also shows on public pages', async () => {
    mockAnonymous()
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    renderApp('/login')
    expect(await screen.findByTestId('offline-banner')).toBeInTheDocument()
  })
})

describe('maintenance / provider unavailable (503)', () => {
  it('shows a banner while an endpoint answers 503 and clears it when that endpoint recovers via "Retry now"', async () => {
    server.use(http.get(`${API}/wallet/`, () => new HttpResponse(null, { status: 503 })))
    await openAs('customer')
    const banner = await screen.findByTestId('maintenance-banner')
    expect(banner).toHaveTextContent(/temporarily unavailable/i)

    server.use(http.get(`${API}/wallet/`, () => HttpResponse.json({ balance_kobo: 0, status: 'active', is_mock: false })))
    await userEvent.click(within(banner).getByRole('button', { name: /retry now/i }))
    await waitFor(() => expect(screen.queryByTestId('maintenance-banner')).not.toBeInTheDocument())
  })
})

describe('TEST MODE banner is gone', () => {
  it('never shows, even if a wallet response carries is_mock (the contract has no such field)', async () => {
    server.use(http.get(`${API}/wallet/`, () => HttpResponse.json({ balance_kobo: 0, status: 'active', is_mock: true })))
    await openAs('customer')
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByTestId('test-mode-banner')).not.toBeInTheDocument()
    expect(screen.queryByText(/TEST MODE/)).not.toBeInTheDocument()
  })
})

describe('coming-soon features', () => {
  it('Cards is a clearly disabled Coming-soon screen with no fake data', async () => {
    await openAs('customer', '/dashboard/cards')
    expect(await screen.findByRole('heading', { level: 1, name: 'Cards' })).toBeInTheDocument()
    expect(screen.getByTestId('coming-soon')).toHaveTextContent(/coming soon/i)
    expect(screen.getByRole('button', { name: /not available yet/i })).toBeDisabled()
    expect(screen.queryByText(/\*\*\*\* \*\*\*\*/)).not.toBeInTheDocument()
    expect(screen.queryByText(/₦/)).not.toBeInTheDocument()
  })

  it.each([
    ['/dashboard/loans', 'Loans'],
    ['/dashboard/business', 'Business tools'],
  ])('%s shows the Coming-soon page', async (route, title) => {
    await openAs('merchant', route)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /not available yet/i })).toBeDisabled()
  })
})

describe('mock money routes render local experiences without API calls', () => {
  it.each([
    ['/dashboard/bills', 'Pay Bills'],
    ['/dashboard/airtime', 'Airtime & Data'],
    ['/dashboard/virtual', 'Fund Wallet'],
  ])('%s', async (route, title) => {
    const hits = []
    server.use(
      ...['bills', 'airtime', 'funding'].map((seg) => http.all(`${API}/${seg}/*`, () => { hits.push(seg); return HttpResponse.json({}) }))
    )
    await openAs('customer', route)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.queryByTestId('coming-soon')).not.toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(hits).toEqual([])
  })
})

describe('flagged-off routes render ComingSoon and make no network call', () => {
  it.each([
    ['/dashboard/notifications', 'Notifications', ['notifications']],
    ['/dashboard/disputes', 'Reports', ['disputes']],
    ['/dashboard/disputes/new', 'Reports', ['disputes']],
  ])('%s', async (route, title) => {
    const hits = []
    server.use(
      ...['bills', 'airtime', 'funding', 'notifications', 'disputes'].map((seg) => http.all(`${API}/${seg}/*`, () => { hits.push(seg); return HttpResponse.json({}) })),
      http.all(`${API}/notifications/`, () => { hits.push('notifications'); return HttpResponse.json({}) })
    )
    await openAs('customer', route)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByTestId('coming-soon')).toHaveTextContent(/coming soon/i)
    expect(screen.getByRole('button', { name: /not available yet/i })).toBeDisabled()
    await new Promise((r) => setTimeout(r, 50))
    expect(hits).toEqual([])
  })

  it('/admin/commissions shows ComingSoon with a way back to the ADMIN home', async () => {
    await openAs('admin', '/admin/commissions')
    expect(await screen.findByRole('heading', { level: 1, name: 'Commissions' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to dashboard/i })).toHaveAttribute('href', '/admin')
  })
})

describe('404 and 403', () => {
  it('unknown URL, signed out: 404 with a way home and to login', async () => {
    mockAnonymous()
    renderApp('/definitely/not/here')
    expect(await screen.findByRole('heading', { level: 1, name: /can't find that page/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /go to home/i })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: /log in/i })).toHaveAttribute('href', '/login')
    await waitFor(() => expect(document.title).toBe('Page not found | NairaFlow'))
  })

  it('unknown URL, signed in: 404 links back to the role home', async () => {
    mockSession(makeUser({ role: 'customer' }))
    renderApp('/dashboard/nope')
    expect(await screen.findByRole('link', { name: /go to my dashboard/i })).toHaveAttribute('href', '/dashboard')
  })

  it('customer on /admin gets the 403 page', async () => {
    mockSession(makeUser({ role: 'customer' }))
    renderApp('/admin')
    expect(await screen.findByRole('heading', { level: 1, name: /don't have access/i })).toBeInTheDocument()
    await waitFor(() => expect(document.title).toBe('Access denied | NairaFlow'))
  })
})

describe('page title, focus and skip link', () => {
  it('sets the title per route and moves focus to the new page heading after navigation', async () => {
    await openAs('customer')
    await userEvent.click(navLink('Transactions'))
    await waitFor(() => expect(document.title).toBe('Transactions | NairaFlow'))
    await waitFor(() => {
      const h1 = within(screen.getByRole('main')).getByRole('heading', { level: 1 })
      expect(h1).toHaveFocus()
    })
  })

  it('the first Tab stop is "Skip to main content", and it moves focus into <main>', async () => {
    const user = userEvent.setup()
    await openAs('customer')
    await user.tab()
    const skip = screen.getByRole('link', { name: /skip to main content/i })
    expect(skip).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('main')).toHaveFocus()
  })
})

describe('lazy route loading', () => {
  it('shows an accessible loading fallback while a route downloads, then the page', async () => {
    let finish
    const Slow = lazy(() => new Promise((resolve) => { finish = resolve }))
    render(
      <QueryClientProvider client={createQueryClient()}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/" element={<Slow />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    )
    expect(screen.getByRole('status', { name: 'Loading page' })).toBeInTheDocument()
    await act(async () => { finish({ default: () => <h1>Loaded page</h1> }) })
    expect(await screen.findByRole('heading', { name: 'Loaded page' })).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Loading page' })).not.toBeInTheDocument()
  })
})

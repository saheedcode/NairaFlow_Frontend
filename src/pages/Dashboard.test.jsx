import { beforeEach, describe, expect, it } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, envelope, makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'
import { invalidateAfterMoneyAction } from '../lib/queryClient.js'

const now = () => new Date().toISOString()
const tx = (over = {}) => ({ reference: 'NF-1', type: 'wallet_transfer', status: 'successful', direction: 'out', amount_kobo: 2000000, description: 'Sent to John Doe', created_at: now(), ...over })

const m = (kobo) => ({ kobo, naira: (kobo / 100).toFixed(2) })
const KYC = {
  tier: 1, tier_name: 'Starter', status: 'approved', verification: 'verified',
  limits: { daily_limit: m(5000000), max_balance: m(30000000), per_transaction: null },
  daily_outflow: m(1000000), remaining_daily_limit: m(4000000),
  next_tier: { tier: 2, tier_name: 'Standard', limits: { daily_limit: m(20000000), max_balance: m(100000000) } },
}

/** recent = wallet/transactions/?page_size=5, overview = wallet/transactions/?date_from=...&date_to=...&page_size=100 */
function mockDashboard({ wallet, kyc = KYC, recent = [], overview = recent, overviewExtra = {}, unread = 0 } = {}) {
  server.use(
    http.get(`${API}/wallet/`, () => HttpResponse.json({ balance_kobo: 24575000, balance_naira: '245750.00', currency: 'NGN', status: 'active', tier: 1, daily_outflow_kobo: 1000000, remaining_daily_limit_kobo: 4000000, limits: { daily_limit_kobo: 5000000, max_balance_kobo: 30000000, per_transaction_kobo: null }, ...wallet })),
    http.get(`${API}/kyc/status/`, () => HttpResponse.json(kyc)),
    http.get(`${API}/notifications/`, () => HttpResponse.json({ unread_count: unread, results: [] })),
    http.get(`${API}/wallet/transactions/`, ({ request }) => {
      const size = new URL(request.url).searchParams.get('page_size')
      return HttpResponse.json(size === '5' ? { count: recent.length, next: null, previous: null, results: recent.slice(0, 5) } : { count: overview.length, next: null, previous: null, results: overview, ...overviewExtra })
    })
  )
}

async function openDashboard(opts) {
  mockSession(makeUser())
  mockDashboard(opts)
  const utils = renderApp('/dashboard')
  await screen.findByRole('heading', { level: 1, name: /welcome back/i })
  return utils
}
const main = () => within(screen.getByRole('main'))

beforeEach(() => {
  resetAuthState()
  localStorage.clear()
})

describe('Dashboard: live data', () => {
  it('shows the balance, limits and recent transactions from the API', async () => {
    await openDashboard({
      recent: [tx({ reference: 'NF-1', direction: 'in', amount_kobo: 5000000, description: 'Received from Gift' }), tx({ reference: 'NF-2' }), tx({ reference: 'NF-3', status: 'reversed', type: 'airtime', description: '', amount_kobo: 100000 })],
    })
    await waitFor(() => expect(screen.getByTestId('balance-value')).toHaveTextContent('₦245,750.00'))
    expect(screen.getByTestId('wallet-currency')).toHaveTextContent('NGN')
    expect(screen.queryByTestId('wallet-number')).not.toBeInTheDocument()
    expect(screen.queryByText(/wallet no\./i)).not.toBeInTheDocument()
    expect(screen.queryByText(/unread notification/i)).not.toBeInTheDocument()

    // Limits card (wallet/, kobo): usage, remaining, daily limit, max balance, no per-transaction limit
    expect(await main().findByText('Remaining today')).toBeInTheDocument()
    expect(screen.getByTestId('limit-used')).toHaveTextContent('₦10,000.00 of ₦50,000.00')
    expect(main().getByText('₦40,000.00')).toBeInTheDocument()
    expect(main().getByText('₦300,000.00')).toBeInTheDocument()
    expect(main().getByText('No per-transaction limit')).toBeInTheDocument()
    // KYC card (kyc/status/): tier name, status, verification, next tier with its limits; no requirements, no upgrade button
    expect(await main().findByText('Next tier: Standard')).toBeInTheDocument()
    expect(main().getByText('Starter')).toBeInTheDocument()
    expect(main().getByText('Approved')).toBeInTheDocument()
    expect(main().getByText('Verified')).toBeInTheDocument()
    expect(main().getByText('₦200,000.00')).toBeInTheDocument()
    expect(main().queryByText(/verify your bvn/i)).not.toBeInTheDocument()
    expect(main().queryByRole('link', { name: /upgrade to tier/i })).not.toBeInTheDocument()

    // Recent transactions: description as title, signed amounts, status pills, relative dates, no sample data
    expect(await main().findByText('Received from Gift')).toBeInTheDocument()
    expect(main().getByText('+₦50,000.00')).toBeInTheDocument()
    expect(main().getByText('Sent to John Doe')).toBeInTheDocument()
    expect(main().getByText('-₦20,000.00')).toBeInTheDocument()
    expect(main().getByText('Airtime purchase')).toBeInTheDocument()
    expect(main().getByText('Reversed')).toBeInTheDocument()
    expect(main().getAllByText('Successful')).toHaveLength(2)
    expect(main().getAllByText('Just now').length).toBeGreaterThan(0) // relative dates
    expect(main().getByRole('link', { name: /view all/i })).toHaveAttribute('href', '/dashboard/transactions')
    expect(screen.queryByText(/245,750.00.*\+5\.2%/)).not.toBeInTheDocument()
  })

  it('quick actions: three live links, four disabled with a Soon tag and no link', async () => {
    await openDashboard()
    const actions = within(main().getByText('Quick actions').closest('section'))
    expect(actions.getByRole('link', { name: 'Send to bank' })).toHaveAttribute('href', '/dashboard/send')
    expect(actions.getByRole('link', { name: 'Statement' })).toHaveAttribute('href', '/dashboard/statement')
    expect(actions.getByRole('link', { name: 'Transactions' })).toHaveAttribute('href', '/dashboard/transactions')
    for (const label of ['Send to Naira user', 'Add money', 'Airtime', 'Pay bills']) {
      expect(actions.queryByRole('link', { name: label }), label).not.toBeInTheDocument()
      const el = actions.getByText(label).closest('[aria-disabled="true"]')
      expect(el, label).not.toBeNull()
      expect(el).toHaveTextContent('Soon')
    }
  })

  it('has a disabled Add money button on the balance card and no funding-account copy UI', async () => {
    await openDashboard()
    await waitFor(() => expect(screen.getByTestId('balance-value')).toBeInTheDocument())
    const btn = screen.getByRole('button', { name: /add money/i })
    expect(btn).toBeDisabled()
    expect(btn).toHaveAccessibleDescription(/funding your wallet is not available yet/i)
    expect(screen.queryByRole('button', { name: /copy wallet number/i })).not.toBeInTheDocument()
  })

  it('shows the highest-tier message when there is no next tier', async () => {
    await openDashboard({ kyc: { tier: 3, tier_name: 'Premium', status: 'approved', next_tier: null } })
    expect(await main().findByText(/highest verification tier/i)).toBeInTheDocument()
    expect(screen.queryByTestId('next-tier')).not.toBeInTheDocument()
  })

  it('refreshes the balance after a money action (invalidateAfterMoneyAction)', async () => {
    const { queryClient } = await openDashboard()
    await waitFor(() => expect(screen.getByTestId('balance-value')).toHaveTextContent('₦245,750.00'))
    mockDashboard({ wallet: { balance_kobo: 24075000 } })
    await act(() => invalidateAfterMoneyAction(queryClient))
    await waitFor(() => expect(screen.getByTestId('balance-value')).toHaveTextContent('₦240,750.00'))
  })
})

describe('Dashboard: 30-day overview', () => {
  it('sums only successful transactions and shows the chart with a table alternative', async () => {
    const overview = [tx({ direction: 'in', amount_kobo: 5000000 }), tx({ amount_kobo: 2000000 }), tx({ status: 'reversed', amount_kobo: 9900000 })]
    await openDashboard({ overview })
    await waitFor(() => expect(screen.getByTestId('total-received')).toHaveTextContent('₦50,000.00'))
    expect(screen.getByTestId('total-sent')).toHaveTextContent('₦20,000.00') // the reversed ₦99,000 is not counted
    expect(screen.getByTestId('total-count')).toHaveTextContent('3')
    expect(await main().findByText('Account overview')).toBeInTheDocument()
    expect(main().getByRole('table', { name: /income and spending/i })).toBeInTheDocument()
  })

  it('says "Showing latest activity" when the backend has more rows than one page, and does not extrapolate', async () => {
    const days = (n) => new Date(Date.now() - n * 86_400_000).toISOString()
    const overview = [tx({ direction: 'in', amount_kobo: 100000, created_at: days(0) }), tx({ amount_kobo: 50000, created_at: days(5) })]
    await openDashboard({ overview, overviewExtra: { count: 250, next: `${API}/wallet/transactions/?page=2&page_size=100` } })
    expect(await main().findByTestId('overview-partial')).toHaveTextContent(/showing latest activity/i)
    expect(screen.getByTestId('total-count')).toHaveTextContent('250') // the backend's own count, not a guess
    expect(screen.getByTestId('total-received')).toHaveTextContent('₦1,000.00') // only fetched rows are summed
    expect(main().getAllByText('latest activity').length).toBeGreaterThan(0)
  })

  it('a partial page whose rows span one day has no chart (needs two days) but the tiles still render', async () => {
    await openDashboard({ overview: [tx(), tx({ reference: 'NF-9' })], overviewExtra: { count: 250, next: `${API}/wallet/transactions/?page=2` } })
    await waitFor(() => expect(screen.getByTestId('total-sent')).toHaveTextContent('₦40,000.00'))
    expect(main().queryByText('Account overview')).not.toBeInTheDocument()
  })

  it('asks for the 30-day window with date_from, date_to and page_size=100', async () => {
    const seen = []
    mockSession(makeUser())
    mockDashboard()
    server.use(http.get(`${API}/wallet/transactions/`, ({ request }) => {
      seen.push(Object.fromEntries(new URL(request.url).searchParams))
      return HttpResponse.json({ count: 0, next: null, previous: null, results: [] })
    }))
    renderApp('/dashboard')
    await waitFor(() => expect(seen.length).toBeGreaterThanOrEqual(2))
    expect(seen.find((q) => q.page_size === '5')).toEqual({ page_size: '5' })
    const win = seen.find((q) => q.page_size === '100')
    expect(win.date_from).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(win.date_to).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(win.date_from < win.date_to).toBe(true)
    expect(seen.some((q) => 'limit' in q || 'from' in q)).toBe(false)
  })

  it('hides the chart when there is no real data', async () => {
    await openDashboard({ recent: [], overview: [] })
    expect(await main().findByText('No transactions yet')).toBeInTheDocument()
    await waitFor(() => expect(main().queryByText('Account overview')).not.toBeInTheDocument())
  })
})

describe('Dashboard: empty, error and isolation', () => {
  it('empty transactions: friendly state, no funding CTA (funding is not available)', async () => {
    await openDashboard()
    expect(await main().findByText('No transactions yet')).toBeInTheDocument()
    expect(main().queryByRole('link', { name: /fund your wallet/i })).not.toBeInTheDocument()
  })

  it('one failing block does not break the page, and Retry recovers it', async () => {
    const user = userEvent.setup()
    mockSession(makeUser())
    mockDashboard({ recent: [tx()] })
    server.use(http.get(`${API}/kyc/status/`, () => HttpResponse.json({ detail: 'Bad request.' }, { status: 400 })))
    renderApp('/dashboard')
    expect(await main().findByText("Couldn't load your verification status")).toBeInTheDocument()
    // everything else still rendered
    await waitFor(() => expect(screen.getByTestId('balance-value')).toHaveTextContent('₦245,750.00'))
    expect(await main().findByText('Sent to John Doe')).toBeInTheDocument()

    server.use(http.get(`${API}/kyc/status/`, () => HttpResponse.json(KYC)))
    await user.click(main().getByRole('button', { name: 'Retry' }))
    expect(await main().findByText('Next tier: Standard')).toBeInTheDocument()
    expect(main().getByText('Remaining today')).toBeInTheDocument() // the limits card never depended on kyc/status/
  })

  it('a failing transactions list shows an error with Retry while the balance stays visible', async () => {
    mockSession(makeUser())
    mockDashboard()
    server.use(http.get(`${API}/wallet/transactions/`, () => HttpResponse.json(envelope('forbidden', 'nope'), { status: 403 })))
    renderApp('/dashboard')
    expect(await main().findByText("Couldn't load transactions")).toBeInTheDocument()
    expect(await main().findByText("Couldn't load your recent activity")).toBeInTheDocument()
    expect(screen.getByTestId('balance-value')).toHaveTextContent('₦245,750.00')
    expect(main().queryByText('Account overview')).toBeInTheDocument() // an error is not "no data"
  })

  it('a failing wallet shows an error tile, not a wrong balance', async () => {
    mockSession(makeUser())
    mockDashboard()
    server.use(http.get(`${API}/wallet/`, () => HttpResponse.json(envelope('forbidden', 'nope'), { status: 403 })))
    renderApp('/dashboard')
    expect(await main().findByText("Couldn't load your balance")).toBeInTheDocument()
    expect(screen.queryByTestId('balance-value')).not.toBeInTheDocument()
  })
})

describe('Dashboard: limits card', () => {
  it('shows a progress bar of outflow against the daily limit (display only)', async () => {
    await openDashboard()
    const bar = await screen.findByRole('progressbar', { name: /daily limit used/i })
    expect(bar).toHaveAttribute('aria-valuenow', '20')
    expect(bar).toHaveAttribute('aria-valuetext', '20% of your daily limit used')
  })

  it('caps the bar at 100% when outflow is above the limit', async () => {
    await openDashboard({ wallet: { daily_outflow_kobo: 9000000 } })
    expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
  })

  it('shows a per-transaction amount when there is one', async () => {
    await openDashboard({ wallet: { limits: { daily_limit_kobo: 5000000, max_balance_kobo: 30000000, per_transaction_kobo: 1000000 } } })
    expect(await main().findByText('Per transaction')).toBeInTheDocument()
    expect(main().getByText('₦10,000.00', { selector: 'dd' })).toBeInTheDocument()
    expect(main().queryByText('No per-transaction limit')).not.toBeInTheDocument()
  })

  it('a zero daily limit hides the bar instead of dividing by zero', async () => {
    await openDashboard({ wallet: { limits: { daily_limit_kobo: 0, max_balance_kobo: 0, per_transaction_kobo: null } } })
    expect(await main().findByText('Remaining today')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('a failing wallet shows an error with Retry in the limits card and recovers', async () => {
    const user = userEvent.setup()
    mockSession(makeUser())
    mockDashboard()
    server.use(http.get(`${API}/wallet/`, () => HttpResponse.json({ detail: 'Bad request.' }, { status: 400 })))
    renderApp('/dashboard')
    expect(await main().findByText("Couldn't load your limits")).toBeInTheDocument()
    mockDashboard()
    await user.click(main().getAllByRole('button', { name: 'Retry' })[0])
    expect(await main().findByText('Remaining today')).toBeInTheDocument()
  })
})

describe('Dashboard: verification card with unknown shapes', () => {
  it('an unknown next_tier shape shows no invented details', async () => {
    await openDashboard({ kyc: { tier: 1, tier_name: 'Starter', status: 'approved', next_tier: { weird: ['x'] } } })
    expect(await main().findByText('A higher tier is available')).toBeInTheDocument()
    const next = within(screen.getByTestId('next-tier'))
    expect(next.queryByText('Daily limit')).not.toBeInTheDocument()
    expect(next.queryByText(/status:/i)).not.toBeInTheDocument()
  })

  it('next_tier with only a name shows the name and nothing else', async () => {
    await openDashboard({ kyc: { tier: 1, status: 'approved', next_tier: { tier_name: 'Standard' } } })
    expect(await main().findByText('Next tier: Standard')).toBeInTheDocument()
    expect(within(screen.getByTestId('next-tier')).queryByText('Daily limit')).not.toBeInTheDocument()
  })

  it('shows only the status when the optional fields are missing', async () => {
    await openDashboard({ kyc: { tier: 1, status: 'pending_review', next_tier: null } })
    expect(await main().findByText('Pending review')).toBeInTheDocument()
    expect(main().queryByText('Verification', { selector: 'dt' })).not.toBeInTheDocument()
  })
})

describe('Dashboard: wallet status', () => {
  it('frozen: shows a banner and disables money actions with an explanation', async () => {
    await openDashboard({ wallet: { status: 'frozen' }, recent: [] })
    expect(await screen.findByTestId('frozen-banner')).toHaveTextContent(/wallet is frozen/i)
    expect(main().queryByRole('link', { name: 'Send to bank' })).not.toBeInTheDocument()
    expect(main().getByText(/unavailable while your wallet is not active/i)).toBeInTheDocument()
    // read-only navigation stays available
    expect(main().getByRole('link', { name: 'Statement' })).toBeInTheDocument()
    expect(main().getByRole('link', { name: 'Transactions' })).toBeInTheDocument()
    expect(await main().findByText('No transactions yet')).toBeInTheDocument()
  })

  it('any non-active status (e.g. suspended) shows the banner with that status', async () => {
    await openDashboard({ wallet: { status: 'suspended' } })
    expect(await screen.findByTestId('frozen-banner')).toHaveTextContent(/wallet is suspended/i)
    expect(await screen.findByTestId('wallet-status')).toHaveTextContent(/suspended/i)
    expect(main().queryByRole('link', { name: 'Send to bank' })).not.toBeInTheDocument()
  })

  it('active: no banner and Send to bank is a link', async () => {
    await openDashboard()
    await waitFor(() => expect(screen.getByTestId('balance-value')).toBeInTheDocument())
    expect(screen.queryByTestId('frozen-banner')).not.toBeInTheDocument()
    expect(main().getByRole('link', { name: 'Send to bank' })).toBeInTheDocument()
  })
})

describe('Dashboard: balance show/hide', () => {
  it('hides the balance, remembers it on this device, and can show it again', async () => {
    const user = userEvent.setup()
    const first = await openDashboard()
    await waitFor(() => expect(screen.getByTestId('balance-value')).toHaveTextContent('₦245,750.00'))
    await user.click(screen.getByRole('button', { name: 'Hide balance' }))
    expect(screen.getByTestId('balance-value')).toHaveTextContent('₦ ••••••')
    expect(screen.getByTestId('balance-value')).not.toHaveTextContent('245')
    expect(localStorage.getItem('nf.dashboard.balanceHidden')).toBe('1')

    first.unmount()
    resetAuthState()
    mockSession(makeUser())
    mockDashboard()
    renderApp('/dashboard')
    await waitFor(() => expect(screen.getByTestId('balance-value')).toHaveTextContent('₦ ••••••'))

    await user.click(screen.getByRole('button', { name: 'Show balance' }))
    expect(screen.getByTestId('balance-value')).toHaveTextContent('₦245,750.00')
    expect(localStorage.getItem('nf.dashboard.balanceHidden')).toBe('0')
  })
})

describe('Dashboard: roles without a wallet', () => {
  it('does not ask for wallet data and points the user home', async () => {
    mockSession(makeUser({ role: 'admin' }))
    renderApp('/dashboard')
    expect(await screen.findByText('This dashboard is for wallet accounts')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /go to my home/i })).toHaveAttribute('href', '/admin')
  })
})

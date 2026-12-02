import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, envelope, makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'

const SUMMARY = { today_total_kobo: 12500000, today_count: 7, updated_at: '2026-11-30T10:00:00Z' }
const INCOMING = {
  results: [
    { id: 'in-1', reference: 'NF-IN-1', amount_kobo: 500000, sender_name: 'Chidi Okeke', store_name: 'Bodija Branch', created_at: '2026-11-30T09:30:00Z', status: 'successful' },
    { id: 'in-2', reference: 'NF-IN-2', amount_kobo: 150050, sender_name: 'Tola Ade', created_at: '2026-11-30T09:10:00Z', status: 'processing' },
  ],
}
const ACCOUNT = { status: 'active', accounts: [{ id: 'a1', label: 'Main', account_number: '9988776655', bank_name: 'Wema Bank', account_name: 'NairaFlow - Ada Stores' }] }
const STORES = { results: [{ id: 's1', name: 'Bodija Branch', status: 'active' }, { id: 's2', name: 'Mokola Kiosk', status: 'inactive' }] }

function mock({ summary = () => HttpResponse.json(SUMMARY), incoming = () => HttpResponse.json(INCOMING), stores = () => HttpResponse.json(STORES), account = () => HttpResponse.json(ACCOUNT), kyc, wallet } = {}) {
  const calls = { summary: 0, incoming: 0 }
  server.use(
    http.get(`${API}/merchant/summary/`, () => { calls.summary += 1; return summary() }),
    http.get(`${API}/merchant/incoming/`, () => { calls.incoming += 1; return incoming() }),
    http.get(`${API}/merchant/stores/`, () => stores()),
    http.get(`${API}/wallet/funding-account/`, () => account()),
    http.get(`${API}/wallet/`, () => HttpResponse.json({ balance_kobo: 2500000, status: 'active', wallet_number: '0123456789', is_mock: false, ...wallet }))
  )
  if (kyc) server.use(http.get(`${API}/kyc/status/`, () => HttpResponse.json(kyc)))
  return calls
}

async function open(opts) {
  mockSession(makeUser({ role: 'merchant' }))
  const calls = mock(opts)
  const utils = renderApp('/dashboard')
  await screen.findByTestId('merchant-dashboard')
  return { ...utils, calls }
}
const page = () => within(screen.getByTestId('merchant-dashboard'))

beforeEach(() => {
  resetAuthState()
  localStorage.clear()
})

describe('Merchant dashboard', () => {
  it('shows the balance, today\'s total and the store count from the backend, formatted from kobo', async () => {
    await open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome back, Ada Obi!' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('balance-value')).toHaveTextContent('₦25,000.00'))
    expect(await page().findByText('₦125,000.00')).toBeInTheDocument()
    expect(page().getByText('7 payments today')).toBeInTheDocument()
    expect(await screen.findByTestId('stores-count')).toHaveTextContent('2')
    expect(page().getByText('1 active')).toBeInTheDocument()
  })

  it('lists incoming transfers; only a backend-successful row says Confirmed', async () => {
    await open()
    const rows = await screen.findAllByTestId('incoming-row')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('Chidi Okeke')).toBeInTheDocument()
    expect(within(rows[0]).getByText('+₦5,000.00')).toBeInTheDocument()
    expect(within(rows[0]).getByText('Confirmed')).toBeInTheDocument()
    expect(within(rows[0]).getByText(/Bodija Branch/)).toBeInTheDocument()
    expect(within(rows[1]).getByText('+₦1,500.50')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Processing')).toBeInTheDocument()
    expect(within(rows[1]).queryByText('Confirmed')).not.toBeInTheDocument()
  })

  it('shows the dedicated account number with a copy button', async () => {
    await open()
    expect(await screen.findByTestId('merchant-account-number')).toHaveTextContent('9988776655')
    expect(page().getByText(/Wema Bank/)).toBeInTheDocument()
    expect(page().getByRole('button', { name: /copy account number/i })).toBeInTheDocument()
  })

  it('shows the merchant business-verification state next to the normal KYC tier', async () => {
    await open({ kyc: { tier: 2, status: 'approved', submissions: { business: { status: 'pending', submitted_at: '2026-11-29T10:00:00Z' } } } })
    const card = await screen.findByTestId('business-kyc-card')
    expect(card).toHaveTextContent('Under review')
    expect(await screen.findByRole('heading', { name: 'Verification' })).toBeInTheDocument()
  })

  it('a business that has not been submitted gets a Verify my business link', async () => {
    await open({ kyc: { tier: 1, status: 'approved' } })
    const card = await screen.findByTestId('business-kyc-card')
    expect(within(card).getByRole('link', { name: 'Verify my business' })).toHaveAttribute('href', '/dashboard/kyc/business')
  })

  it('empty feed shows an empty state, not an error', async () => {
    await open({ incoming: () => HttpResponse.json({ results: [] }) })
    expect(await screen.findByText('No incoming transfers yet')).toBeInTheDocument()
  })

  it('one failing block does not blank the rest: today\'s total errors with Retry while the feed still renders', async () => {
    let fail = true
    await open({ summary: () => (fail ? HttpResponse.json(envelope('validation_error', 'x'), { status: 400 }) : HttpResponse.json(SUMMARY)) })
    expect(await screen.findByText("Couldn't load today's total")).toBeInTheDocument()
    expect(await screen.findAllByTestId('incoming-row')).toHaveLength(2)
    fail = false
    const tile = screen.getByText("Couldn't load today's total").closest('[role="alert"]')
    await userEvent.click(within(tile).getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('₦125,000.00')).toBeInTheDocument()
  })

  it('a failed feed shows an error with Retry that recovers', async () => {
    let fail = true
    await open({ incoming: () => (fail ? HttpResponse.json(envelope('validation_error', 'x'), { status: 400 }) : HttpResponse.json(INCOMING)) })
    expect(await screen.findByText("Couldn't load incoming transfers")).toBeInTheDocument()
    fail = false
    const box = screen.getByText("Couldn't load incoming transfers").closest('[role="alert"]')
    await userEvent.click(within(box).getByRole('button', { name: 'Retry' }))
    expect(await screen.findAllByTestId('incoming-row')).toHaveLength(2)
  })

  it('endpoints the server does not have are said to be unavailable, never faked', async () => {
    const notFound = () => HttpResponse.json(envelope('not_found', 'Not found'), { status: 404 })
    await open({ summary: notFound, incoming: notFound, stores: notFound, account: notFound })
    expect(await screen.findByText("Incoming transfers aren't available yet")).toBeInTheDocument()
    expect(screen.getByTestId('today-total')).toHaveTextContent('—')
    expect(screen.getByTestId('stores-count')).toHaveTextContent('—')
    expect(screen.getByText("Your account number isn't available yet.")).toBeInTheDocument()
  })

  it('a pending account number is described as being prepared', async () => {
    await open({ account: () => HttpResponse.json({ status: 'pending' }) })
    expect(await screen.findByTestId('accounts-pending')).toHaveTextContent(/being prepared/i)
  })

  it('a refresh that brings a new payment announces it and refetches today\'s total from the backend', async () => {
    let list = INCOMING
    const { queryClient, calls } = await open({ incoming: () => HttpResponse.json(list) })
    await screen.findAllByTestId('incoming-row')
    expect(screen.getByTestId('incoming-announcer')).toHaveTextContent('')
    const before = calls.summary
    list = { results: [{ id: 'in-3', amount_kobo: 700000, sender_name: 'Bola Sade', created_at: '2026-11-30T10:05:00Z', status: 'successful' }, ...INCOMING.results] }
    await queryClient.invalidateQueries({ queryKey: ['nf', 'merchant', 'incoming'] })
    await waitFor(() => expect(screen.getByTestId('incoming-announcer')).toHaveTextContent('New payment: ₦7,000.00 from Bola Sade'))
    await waitFor(() => expect(calls.summary).toBeGreaterThan(before))
    expect(screen.getAllByTestId('incoming-row')).toHaveLength(3)
  })

  it('a frozen wallet shows the banner and withholds the account numbers', async () => {
    await open({ wallet: { status: 'frozen' } })
    expect(await screen.findByTestId('frozen-banner')).toBeInTheDocument()
    expect(await screen.findByText(/hidden while your wallet is frozen/i)).toBeInTheDocument()
    expect(screen.queryByTestId('merchant-account-number')).not.toBeInTheDocument()
  })
})

describe('Customers never get the merchant dashboard', () => {
  it('a customer sees the normal dashboard and no merchant request is made', async () => {
    mockSession(makeUser({ role: 'customer' }))
    let merchantCalls = 0
    server.use(
      http.get(`${API}/merchant/summary/`, () => { merchantCalls += 1; return HttpResponse.json(SUMMARY) }),
      http.get(`${API}/merchant/incoming/`, () => { merchantCalls += 1; return HttpResponse.json(INCOMING) })
    )
    renderApp('/dashboard')
    expect(await screen.findByRole('heading', { level: 1, name: /Welcome back/ })).toBeInTheDocument()
    expect(screen.queryByTestId('merchant-dashboard')).not.toBeInTheDocument()
    expect(screen.queryByText('Incoming transfers')).not.toBeInTheDocument()
    expect(merchantCalls).toBe(0)
  })
})

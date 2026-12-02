import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { API, makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'
import { server } from '../test/server.js'

beforeEach(() => {
  resetAuthState()
})

describe('wallet statement', () => {
  it('validates required dates and rejects a range of 365 days without requesting it', async () => {
    mockSession()
    renderApp('/dashboard/statement')
    const heading = await screen.findByRole('heading', { name: 'Wallet statement' }, { timeout: 5000 })
    const main = within(heading.closest('main'))
    await userEvent.click(screen.getByRole('button', { name: 'Preview statement' }))
    expect(await main.findByRole('alert')).toHaveTextContent('Choose both a start date and an end date.')

    fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: '2025-01-01' } })
    fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: '2026-01-01' } })
    await userEvent.click(screen.getByRole('button', { name: 'Preview statement' }))
    expect(await main.findByRole('alert')).toHaveTextContent('shorter than 365 days')
  })

  it('previews backend data and downloads the backend CSV without rewriting it', async () => {
    mockSession(makeUser())
    const calls = []
    server.use(
      http.get(`${API}/wallet/statement/`, ({ request }) => {
        const url = new URL(request.url)
        calls.push({ export: url.searchParams.get('export'), from: url.searchParams.get('date_from'), to: url.searchParams.get('date_to') })
        if (url.searchParams.get('export') === 'csv') {
          return new HttpResponse('backend,csv\n1,2\n', { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="wallet.csv"' } })
        }
        return HttpResponse.json({
          date_from: '2026-11-01',
          date_to: '2026-11-02',
          opening_balance_kobo: 10_000,
          closing_balance_kobo: 12_500,
          count: 1,
          lines: [{ reference: 'NF-1', amount_kobo: 2_500 }],
        })
      })
    )
    renderApp('/dashboard/statement')
    await screen.findByRole('heading', { name: 'Wallet statement' }, { timeout: 5000 })
    fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: '2026-11-01' } })
    fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: '2026-11-02' } })
    await userEvent.click(screen.getByRole('button', { name: 'Preview statement' }))
    expect(await screen.findByText('₦100.00')).toBeInTheDocument()
    expect(screen.getByText('₦125.00')).toBeInTheDocument()
    expect(screen.getByText('NF-1')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Download CSV/ }))
    await waitFor(() => expect(calls.some((call) => call.export === 'csv')).toBe(true))
    expect(calls.filter((call) => call.export === 'csv')).toEqual([{ export: 'csv', from: '2026-11-01', to: '2026-11-02' }])
  })
})

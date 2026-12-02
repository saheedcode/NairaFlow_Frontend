import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'

beforeEach(() => {
  resetAuthState()
})

describe('admin earnings summary', () => {
  it('renders only the five backend summary values and does not request an unsupported series', async () => {
    mockSession(makeUser({ role: 'admin' }))
    let summaryCalls = 0
    let seriesCalls = 0
    server.use(
      http.get(`${API}/admin/earnings/dashboard/`, () => {
        summaryCalls += 1
        return HttpResponse.json({
          settled_kobo: 12_500_000,
          available_kobo: 9_000_050,
          pending_kobo: 3_500_000,
          withdrawn_kobo: 0,
          in_flight_kobo: 150_000,
        })
      }),
      http.get(`${API}/admin/earnings/series/`, () => {
        seriesCalls += 1
        return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
      })
    )
    renderApp('/admin/earnings')

    await screen.findByRole('heading', { level: 1, name: 'Platform earnings' }, { timeout: 5000 })
    const list = await screen.findByRole('list', { name: 'Earnings summary' })
    await waitFor(() => expect(list).not.toHaveAttribute('aria-busy', 'true'))
    expect(within(list).getByTestId('tile-settled')).toHaveTextContent('₦125,000.00')
    expect(within(list).getByTestId('tile-available')).toHaveTextContent('₦90,000.50')
    expect(within(list).getByTestId('tile-pending')).toHaveTextContent('₦35,000.00')
    expect(within(list).getByTestId('tile-withdrawn')).toHaveTextContent('₦0.00')
    expect(within(list).getByTestId('tile-in-flight')).toHaveTextContent('₦1,500.00')
    await waitFor(() => expect(summaryCalls).toBe(1))
    expect(seriesCalls).toBe(0)
    expect(screen.queryByRole('region', { name: 'Earnings over time' })).not.toBeInTheDocument()
  })

  it('does not present absent fields as zero', async () => {
    mockSession(makeUser({ role: 'admin' }))
    server.use(http.get(`${API}/admin/earnings/dashboard/`, () => HttpResponse.json({ available_kobo: 100 })))
    renderApp('/admin/earnings')
    const list = await screen.findByRole('list', { name: 'Earnings summary' })
    await waitFor(() => expect(list).not.toHaveAttribute('aria-busy', 'true'))
    expect(within(list).getByTestId('tile-available')).toHaveTextContent('₦1.00')
    expect(within(list).getByTestId('tile-settled')).toHaveTextContent('—')
  })
})

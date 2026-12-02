import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'

const tx = (over = {}) => ({
  id: 1, reference: 'NF-1', type: 'wallet_transfer', direction: 'out', status: 'successful',
  amount_kobo: 1000000, amount_naira: '10000.00', balance_after_kobo: 24575000, balance_after_naira: '245750.00',
  description: 'Sent to Bola Ade', created_at: '2026-11-20T10:00:00Z', ...over,
})

/** A DRF page-number response for `rows`, with real next/previous links on the API host. */
function pageOf(rows, { count = rows.length, page = 1, size = 20 } = {}) {
  const last = Math.max(1, Math.ceil(count / size))
  const link = (n) => `${API}/wallet/transactions/?${n > 1 ? `page=${n}&` : ''}page_size=${size}`
  return { count, next: page < last ? link(page + 1) : null, previous: page > 1 ? link(page - 1) : null, results: rows }
}

/** Records the query string of every wallet/transactions/ request and answers with `respond(params)`. */
function mockList(respond = () => pageOf([])) {
  const requests = []
  server.use(
    http.get(`${API}/wallet/transactions/`, async ({ request }) => {
      const params = new URL(request.url).searchParams
      requests.push(params)
      const out = await respond(params)
      return out instanceof Response ? out : HttpResponse.json(out)
    })
  )
  return requests
}

async function openList(route = '/dashboard/transactions') {
  mockSession(makeUser())
  const utils = renderApp(route)
  await screen.findByRole('heading', { level: 1, name: 'Transactions' })
  return utils
}
const main = () => within(screen.getByRole('main'))
const results = () => within(screen.getByRole('region', { name: 'Transactions' })) // the rows only, not the filter dropdowns
const filtersForm = () => within(screen.getByRole('search', { name: 'Filter transactions' }))
const pager = () => within(screen.getByRole('navigation', { name: 'Pagination' }))
const here = () => screen.getByTestId('location').textContent
const rowsOnly = (name) => results().findAllByText(name)

beforeEach(() => {
  resetAuthState()
  localStorage.clear()
})

describe('Transactions: live list (wallet/transactions/)', () => {
  it('shows contract rows with signed amounts and balance after, and no sample data', async () => {
    mockList(() => pageOf([
      tx(),
      tx({ id: 2, reference: 'NF-2', direction: 'in', type: 'wallet_funding', amount_kobo: 2500050, balance_after_kobo: 27075050, description: 'Wallet funding' }),
    ]))
    await openList()
    expect((await rowsOnly('Sent to Bola Ade')).length).toBeGreaterThan(0)
    expect(results().getAllByText('-₦10,000.00').length).toBeGreaterThan(0)
    expect(results().getAllByText('+₦25,000.50').length).toBeGreaterThan(0)
    expect(results().getAllByText('₦245,750.00').length).toBeGreaterThan(0) // balance after
    expect(results().getByText('NF-1')).toBeInTheDocument() // reference under the description (desktop)
    expect(main().queryByText(/John Doe|Salary Credit|DSTV Subscription|48 transactions/)).not.toBeInTheDocument()
  })

  it('a reversed row shows a Reversed pill and no sign; only successful rows are signed', async () => {
    mockList(() => pageOf([tx(), tx({ id: 2, reference: 'NF-2', status: 'reversed', description: 'Reversed transfer' })]))
    await openList()
    await rowsOnly('Reversed transfer')
    expect(results().getAllByText('Reversed').length).toBeGreaterThan(0)
    expect(results().getAllByText('Successful').length).toBeGreaterThan(0)
    expect(results().getAllByText('-₦10,000.00')).toHaveLength(2) // mobile + desktop copy of the one successful row
    expect(results().getAllByText('₦10,000.00')).toHaveLength(2) // the reversed row: no sign
  })

  it('each row is one button that opens the details dialog (not a link: there is no detail page)', async () => {
    mockList(() => pageOf([tx()]))
    await openList()
    await rowsOnly('Sent to Bola Ade')
    expect(results().queryAllByRole('link')).toHaveLength(0)
    expect(results().getByRole('button', { name: /view details: sent to bola ade/i })).toBeInTheDocument()
  })

  it('the first request is page 1 of 20 with no filters, no search and no cursor', async () => {
    const requests = mockList()
    await openList()
    await waitFor(() => expect(requests.length).toBeGreaterThan(0))
    expect(requests[0].get('page')).toBe('1')
    expect(requests[0].get('page_size')).toBe('20')
    for (const k of ['q', 'search', 'cursor', 'limit', 'direction', 'type', 'status', 'date_from', 'date_to']) expect(requests[0].has(k)).toBe(false)
  })

  it('empty (no filters): says so, and Export is disabled', async () => {
    mockList()
    await openList()
    expect(await main().findByText('No activity yet')).toBeInTheDocument()
    expect(main().queryByRole('link', { name: /fund wallet/i })).not.toBeInTheDocument()
    expect(main().getByRole('button', { name: /export this page/i })).toBeDisabled()
  })

  it('shows a skeleton while loading', async () => {
    let release
    const gate = new Promise((r) => { release = r })
    mockList(async () => { await gate; return pageOf([tx()]) })
    await openList()
    expect(screen.getByRole('region', { name: 'Transactions' }).querySelector('[aria-busy="true"]')).not.toBeNull()
    release()
    expect((await rowsOnly('Sent to Bola Ade')).length).toBeGreaterThan(0)
  })

  it('error: shows the message with Retry, and Retry recovers', async () => {
    let fail = true
    mockList(() => (fail ? HttpResponse.json({ detail: 'Bad request.' }, { status: 400 }) : pageOf([tx()])))
    await openList()
    expect(await main().findByText(/couldn't load your transactions/i)).toBeInTheDocument()
    fail = false
    await userEvent.click(main().getByRole('button', { name: /^retry$/i }))
    expect((await rowsOnly('Sent to Bola Ade')).length).toBeGreaterThan(0)
  })
})

describe('Transactions: filters live in the URL', () => {
  it('reads every filter from the URL, sends it to the API, and shows it in the controls', async () => {
    const requests = mockList()
    await openList('/dashboard/transactions?direction=out&type=airtime&status=reversed&date_from=2026-11-01&date_to=2026-11-28&page_size=50')
    await waitFor(() => expect(requests.length).toBeGreaterThan(0))
    const p = requests[0]
    expect(Object.fromEntries(p.entries())).toEqual({ direction: 'out', type: 'airtime', status: 'reversed', date_from: '2026-11-01', date_to: '2026-11-28', page: '1', page_size: '50' })
    expect(filtersForm().getByLabelText('Direction')).toHaveValue('out')
    expect(filtersForm().getByLabelText('Type')).toHaveValue('airtime') // not seen in data yet, but kept because it is in the URL
    expect(filtersForm().getByLabelText('Status')).toHaveValue('reversed')
    expect(filtersForm().getByLabelText('From')).toHaveValue('2026-11-01')
    expect(filtersForm().getByLabelText('To')).toHaveValue('2026-11-28')
  })

  it('changing a filter updates the URL and refetches from the server', async () => {
    const requests = mockList()
    await openList()
    await userEvent.selectOptions(filtersForm().getByLabelText('Direction'), 'in')
    expect(here()).toContain('direction=in')
    await waitFor(() => expect(requests.some((p) => p.get('direction') === 'in')).toBe(true))
    await userEvent.selectOptions(filtersForm().getByLabelText('Status'), 'successful')
    expect(here()).toContain('status=successful')
    expect(here()).toContain('direction=in') // the earlier filter is kept
  })

  it('Status offers only All, Successful and Reversed', async () => {
    mockList()
    await openList()
    const options = within(filtersForm().getByLabelText('Status')).getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['All statuses', 'Successful', 'Reversed'])
  })

  it('Type options come from the rows seen (plus All) and survive choosing one type', async () => {
    mockList((p) => (p.get('type') === 'airtime'
      ? pageOf([tx({ id: 3, reference: 'NF-3', type: 'airtime', description: 'MTN airtime' })])
      : pageOf([tx(), tx({ id: 3, reference: 'NF-3', type: 'airtime', description: 'MTN airtime' })])))
    await openList()
    const typeSelect = () => filtersForm().getByLabelText('Type')
    await waitFor(() => expect(within(typeSelect()).getAllByRole('option').map((o) => o.textContent)).toEqual(['All types', 'Airtime purchase', 'Wallet transfer']))
    expect(within(typeSelect()).queryByRole('option', { name: /electricity|cable/i })).not.toBeInTheDocument() // nothing hardcoded
    await userEvent.selectOptions(typeSelect(), 'airtime')
    expect(here()).toContain('type=airtime')
    await waitFor(() => expect(results().queryByText('Sent to Bola Ade')).not.toBeInTheDocument())
    expect(within(typeSelect()).getAllByRole('option').map((o) => o.textContent)).toEqual(['All types', 'Airtime purchase', 'Wallet transfer'])
  })

  it('a quick range button sets date_from/date_to, and All time removes them', async () => {
    mockList()
    await openList()
    await userEvent.click(filtersForm().getByRole('button', { name: 'Last 7 days' }))
    expect(here()).toMatch(/date_from=\d{4}-\d{2}-\d{2}/)
    expect(here()).toMatch(/date_to=\d{4}-\d{2}-\d{2}/)
    await userEvent.click(filtersForm().getByRole('button', { name: 'All time' }))
    expect(here()).not.toContain('date_from=')
    expect(here()).not.toContain('date_to=')
  })

  it('changing a filter goes back to page 1', async () => {
    const requests = mockList((p) => pageOf([tx()], { count: 100, page: Number(p.get('page')) }))
    await openList('/dashboard/transactions?page=3')
    await waitFor(() => expect(requests.some((p) => p.get('page') === '3')).toBe(true))
    await userEvent.selectOptions(filtersForm().getByLabelText('Direction'), 'out')
    expect(here()).not.toContain('page=')
    await waitFor(() => expect(requests.at(-1).get('page')).toBe('1'))
  })

  it('empty with filters on says no match, and Clear filters resets the URL', async () => {
    mockList()
    await openList('/dashboard/transactions?status=reversed&page_size=50')
    expect(await main().findByText('No results for these filters')).toBeInTheDocument()
    await userEvent.click(main().getAllByRole('button', { name: 'Clear filters' })[0])
    await waitFor(() => expect(here()).toBe('/dashboard/transactions?page_size=50')) // the page size is not a filter
  })

  it('ignores junk in the URL instead of sending it to the API', async () => {
    const requests = mockList()
    await openList('/dashboard/transactions?direction=sideways&status=failed&type=%3Cscript%3E&date_from=never&page=-4&page_size=7')
    await waitFor(() => expect(requests.length).toBeGreaterThan(0))
    expect(Object.fromEntries(requests[0].entries())).toEqual({ page: '1', page_size: '20' })
  })

  it('has no text search: the old ?search= is ignored and there is no Search field', async () => {
    const requests = mockList()
    await openList('/dashboard/transactions?search=bola')
    await waitFor(() => expect(requests.length).toBeGreaterThan(0))
    expect(requests[0].has('q')).toBe(false)
    expect(requests[0].has('search')).toBe(false)
    expect(screen.queryByLabelText('Search')).not.toBeInTheDocument()
  })
})

describe('Transactions: date range validation', () => {
  it('a From date after the To date shows a message and sends no request', async () => {
    const requests = mockList()
    await openList('/dashboard/transactions?date_from=2026-11-28&date_to=2026-11-01')
    expect(await screen.findByText('Check the date range')).toBeInTheDocument()
    expect(filtersForm().getByRole('alert')).toHaveTextContent(/must be on or before/i)
    expect(filtersForm().getByLabelText('From')).toHaveAttribute('aria-invalid', 'true')
    expect(requests).toHaveLength(0)
    expect(main().getByRole('button', { name: /export this page/i })).toBeDisabled()
  })

  it('typing a To date before From shows the message and does not fetch; fixing it fetches', async () => {
    const requests = mockList()
    await openList('/dashboard/transactions?date_from=2026-11-20&date_to=2026-11-28')
    await waitFor(() => expect(requests.length).toBeGreaterThan(0))
    const before = requests.length
    fireEvent.change(filtersForm().getByLabelText('To'), { target: { value: '2026-11-10' } })
    expect(await screen.findByText(/must be on or before/i)).toBeInTheDocument()
    expect(here()).toContain('date_to=2026-11-10')
    expect(requests.length).toBe(before)
    fireEvent.change(filtersForm().getByLabelText('From'), { target: { value: '2026-11-01' } })
    await waitFor(() => expect(requests.length).toBeGreaterThan(before))
    expect(requests.at(-1).get('date_from')).toBe('2026-11-01')
    expect(requests.at(-1).get('date_to')).toBe('2026-11-10')
    expect(screen.queryByText(/must be on or before/i)).not.toBeInTheDocument()
  })

  it('the same day on both ends is a valid range', async () => {
    const requests = mockList()
    await openList('/dashboard/transactions?date_from=2026-11-20&date_to=2026-11-20')
    await waitFor(() => expect(requests.length).toBeGreaterThan(0))
    expect(screen.queryByText(/must be on or before/i)).not.toBeInTheDocument()
  })

  it('Clear filters from the range message resets the dates', async () => {
    mockList()
    await openList('/dashboard/transactions?date_from=2026-11-28&date_to=2026-11-01')
    await screen.findByText('Check the date range')
    await userEvent.click(main().getAllByRole('button', { name: 'Clear filters' })[0])
    await waitFor(() => expect(here()).toBe('/dashboard/transactions'))
    expect(await main().findByText('No activity yet')).toBeInTheDocument()
  })
})

describe('Transactions: page-number pagination', () => {
  const dataset = (p) => {
    const page = Number(p.get('page') || 1)
    const size = Number(p.get('page_size') || 20)
    const rows = Array.from({ length: Math.min(size, 45 - (page - 1) * size) }, (_, i) => tx({ id: page * 1000 + i, reference: `NF-${page}-${i}`, description: `Row ${page}.${i}` }))
    return pageOf(rows, { count: 45, page, size })
  }

  it('shows "Page 1 of 3" and the range; Previous is disabled on the first page', async () => {
    mockList(dataset)
    await openList()
    await rowsOnly('Row 1.0')
    expect(pager().getByText('Page 1 of 3')).toBeInTheDocument()
    expect(results().getByText('Showing 1\u201320 of 45 transactions')).toBeInTheDocument()
    expect(pager().getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(pager().getByRole('button', { name: 'Next page' })).toBeEnabled()
  })

  it('Next and Previous move through pages, keep the URL in sync, and the last page has no Next', async () => {
    const requests = mockList(dataset)
    await openList()
    await rowsOnly('Row 1.0')
    await userEvent.click(pager().getByRole('button', { name: 'Next page' }))
    expect(here()).toContain('page=2')
    await rowsOnly('Row 2.0')
    expect(requests.at(-1).get('page')).toBe('2')
    expect(results().queryByText('Row 1.0')).not.toBeInTheDocument()
    expect(results().getByText('Showing 21\u201340 of 45 transactions')).toBeInTheDocument()
    await userEvent.click(pager().getByRole('button', { name: 'Next page' }))
    await rowsOnly('Row 3.0')
    expect(results().getByText('Showing 41\u201345 of 45 transactions')).toBeInTheDocument()
    expect(pager().getByRole('button', { name: 'Next page' })).toBeDisabled()
    await userEvent.click(pager().getByRole('button', { name: 'Previous page' }))
    await userEvent.click(pager().getByRole('button', { name: 'Previous page' }))
    await rowsOnly('Row 1.0')
    expect(here()).not.toContain('page=') // page 1 is the clean URL
  })

  it('opening a page from the URL loads that page', async () => {
    const requests = mockList(dataset)
    await openList('/dashboard/transactions?page=2')
    await rowsOnly('Row 2.0')
    expect(requests[0].get('page')).toBe('2')
    expect(pager().getByText('Page 2 of 3')).toBeInTheDocument()
  })

  it('the page size picker offers 20, 50 and 100, sends page_size, and goes back to page 1', async () => {
    const requests = mockList(dataset)
    await openList('/dashboard/transactions?page=2')
    await rowsOnly('Row 2.0')
    const size = results().getByLabelText('Rows per page')
    expect(within(size).getAllByRole('option').map((o) => o.textContent)).toEqual(['20', '50', '100'])
    await userEvent.selectOptions(size, '50')
    expect(here()).toContain('page_size=50')
    expect(here()).not.toContain('page=2')
    await waitFor(() => expect(requests.at(-1).get('page_size')).toBe('50'))
    expect(requests.at(-1).get('page')).toBe('1')
    await rowsOnly('Row 1.0')
    expect(pager().getByText('Page 1 of 1')).toBeInTheDocument()
  })

  it('keeps the current rows on screen, and disables paging, while the next page loads', async () => {
    let release
    const gate = new Promise((r) => { release = r })
    mockList(async (p) => {
      if (p.get('page') === '2') await gate
      return dataset(p)
    })
    await openList()
    await rowsOnly('Row 1.0')
    await userEvent.click(pager().getByRole('button', { name: 'Next page' }))
    expect(results().getAllByText('Row 1.0').length).toBeGreaterThan(0) // no flash of an empty table
    expect(pager().getByRole('button', { name: 'Next page' })).toBeDisabled()
    release()
    await rowsOnly('Row 2.0')
    expect(pager().getByRole('button', { name: 'Next page' })).toBeEnabled()
  })

  it('a page past the end (404 Invalid page) says so and offers the first page', async () => {
    mockList((p) => (p.get('page') === '9' ? HttpResponse.json({ detail: 'Invalid page.' }, { status: 404 }) : dataset(p)))
    await openList('/dashboard/transactions?page=9')
    expect(await main().findByText("That page doesn't exist")).toBeInTheDocument()
    await userEvent.click(main().getByRole('button', { name: 'Go to first page' }))
    await rowsOnly('Row 1.0')
    expect(here()).not.toContain('page=')
  })

  it('a failed next page shows the error with Retry, and Retry loads it', async () => {
    let fail = true
    mockList((p) => (p.get('page') === '2' && fail ? HttpResponse.json({ detail: 'Bad request.' }, { status: 400 }) : dataset(p)))
    await openList()
    await rowsOnly('Row 1.0')
    await userEvent.click(pager().getByRole('button', { name: 'Next page' }))
    expect(await main().findByText(/couldn't load your transactions/i)).toBeInTheDocument()
    fail = false
    await userEvent.click(main().getByRole('button', { name: /^retry$/i }))
    await rowsOnly('Row 2.0')
  })
})

describe('Transactions: export this page', () => {
  it('exports the rows on screen, labelled with their count, and a hostile description cannot become a formula', async () => {
    mockList(() => pageOf([tx({ description: '=HYPERLINK("http://evil","x")' }), tx({ id: 2, reference: 'NF-2', description: 'Dayo' })]))
    let blob
    URL.createObjectURL = vi.fn((b) => { blob = b; return 'blob:x' })
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await openList()
    await rowsOnly('Dayo')
    await userEvent.click(main().getByRole('button', { name: /export this page \(2\)/i }))
    expect(click).toHaveBeenCalledTimes(1)
    const text = await new Promise((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.readAsText(blob)
    })
    expect(text).toContain('"Reference"')
    expect(text).toContain('"NF-1"')
    expect(text).toContain('"Balance after (NGN)"')
    expect(text).toContain(`"'=HYPERLINK(`)
    expect(text).not.toMatch(/,"=HYPERLINK/)
    click.mockRestore()
  })
})

describe('Transactions: details dialog (built from the fetched row)', () => {
  const dialog = () => screen.getByRole('dialog', { name: 'Transaction details' })
  const open = async (name = /view details: sent to bola ade/i) => {
    const opener = await results().findByRole('button', { name })
    await userEvent.click(opener)
    return opener
  }

  it('shows every field of the row, with no extra network request', async () => {
    const requests = mockList(() => pageOf([tx()]))
    await openList()
    await rowsOnly('Sent to Bola Ade')
    const before = requests.length
    await open()
    const d = within(dialog())
    expect(d.getByTestId('receipt-id')).toHaveTextContent('1')
    expect(d.getByTestId('receipt-reference')).toHaveTextContent('NF-1')
    expect(d.getByText('Money out (debit)')).toBeInTheDocument()
    expect(d.getByTestId('receipt-amount')).toHaveTextContent('-₦10,000.00')
    expect(d.getByTestId('receipt-balance')).toHaveTextContent('₦245,750.00')
    expect(d.getByText('Sent to Bola Ade')).toBeInTheDocument() // description
    expect(d.getAllByText('Successful').length).toBeGreaterThan(0)
    expect(d.getByText(/Nov 20, 2026|20 Nov 2026|20\/11\/2026|2026/)).toBeInTheDocument() // created_at, Lagos time
    expect(requests.length).toBe(before)
  })

  it('a credit and a reversed row read correctly (no sign on a reversed amount)', async () => {
    mockList(() => pageOf([
      tx({ id: 2, reference: 'NF-2', direction: 'in', type: 'wallet_funding', description: 'Wallet funding', amount_kobo: 2500050 }),
      tx({ id: 3, reference: 'NF-3', status: 'reversed', description: 'Reversed transfer' }),
    ]))
    await openList()
    await rowsOnly('Wallet funding')
    await open(/view details: wallet funding/i)
    expect(within(dialog()).getByText('Money in (credit)')).toBeInTheDocument()
    expect(within(dialog()).getByTestId('receipt-amount')).toHaveTextContent('+₦25,000.50')
    await userEvent.keyboard('{Escape}')
    await open(/view details: reversed transfer/i)
    expect(within(dialog()).getByTestId('receipt-amount')).toHaveTextContent('₦10,000.00')
    expect(within(dialog()).getByTestId('receipt-amount')).not.toHaveTextContent(/[+-]₦/)
    expect(within(dialog()).getAllByText('Reversed').length).toBeGreaterThan(0)
  })

  it('missing fields show a dash, never invented values', async () => {
    mockList(() => pageOf([tx({ description: '', balance_after_kobo: null, amount_kobo: null, type: 'misc_thing' })]))
    await openList()
    await open(/view details/i)
    expect(within(dialog()).getByTestId('receipt-balance')).toHaveTextContent('—')
    expect(within(dialog()).getByTestId('receipt-amount')).toHaveTextContent('—')
  })

  it('traps focus, closes on Escape and the Close button, and returns focus to the row', async () => {
    mockList(() => pageOf([tx()]))
    await openList()
    await rowsOnly('Sent to Bola Ade')
    const opener = await open()
    const d = dialog()
    expect(d.contains(document.activeElement)).toBe(true)
    for (let i = 0; i < 12; i += 1) {
      await userEvent.tab()
      expect(d.contains(document.activeElement)).toBe(true) // never escapes to the page behind
    }
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
    await userEvent.click(opener)
    const closers = within(dialog()).getAllByRole('button', { name: 'Close' })
    await userEvent.click(closers[closers.length - 1]) // the footer Close button
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('copies the reference', async () => {
    mockList(() => pageOf([tx()]))
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await openList()
    await rowsOnly('Sent to Bola Ade')
    await open()
    await userEvent.click(within(dialog()).getByRole('button', { name: /copy reference nf-1/i }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('NF-1'))
  })

  it('Report a problem is disabled and says why (disputes are not available yet)', async () => {
    mockList(() => pageOf([tx()]))
    await openList()
    await rowsOnly('Sent to Bola Ade')
    await open()
    const report = within(dialog()).getByRole('button', { name: /report a problem/i })
    expect(report).toBeDisabled()
    expect(report).toHaveAccessibleDescription(/not available yet/i)
    expect(within(dialog()).queryByRole('link', { name: /report/i })).not.toBeInTheDocument()
  })

  it('print: the receipt is the only printable part and no controls are inside it; Print calls window.print', async () => {
    mockList(() => pageOf([tx()]))
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    await openList()
    await rowsOnly('Sent to Bola Ade')
    await open()
    const receipt = document.getElementById('receipt')
    expect(receipt).not.toBeNull()
    expect(document.querySelectorAll('#receipt')).toHaveLength(1)
    expect(receipt.querySelector('button, a, input, select, nav, header')).toBeNull() // no chrome on paper
    const actions = within(dialog()).getByRole('button', { name: /print/i }).closest('.no-print')
    expect(actions).not.toBeNull()
    expect(receipt.contains(actions)).toBe(false)
    await userEvent.click(within(dialog()).getByRole('button', { name: /print/i }))
    expect(print).toHaveBeenCalledTimes(1)
    print.mockRestore()
  })

  it('description text is rendered as plain text, never as HTML', async () => {
    mockList(() => pageOf([tx({ description: '<img src=x onerror=alert(1)> <b>hi</b>' })]))
    await openList()
    await open(/view details/i)
    expect(dialog().querySelector('img, b')).toBeNull()
    expect(within(dialog()).getByText('<img src=x onerror=alert(1)> <b>hi</b>')).toBeInTheDocument()
  })
})

describe('Transactions: old links', () => {
  it('?reference= (old Fund Wallet links) no longer redirects to a detail page', async () => {
    const requests = mockList()
    await openList('/dashboard/transactions?reference=FND-9')
    await waitFor(() => expect(requests.length).toBeGreaterThan(0))
    expect(here()).not.toContain('/FND-9')
    expect(requests[0].has('reference')).toBe(false)
  })
})

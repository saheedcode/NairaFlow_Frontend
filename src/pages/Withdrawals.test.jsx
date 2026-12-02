import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { API, makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'
import { server } from '../test/server.js'

beforeEach(() => {
  resetAuthState()
})

describe('customer bank withdrawals', () => {
  it('quotes and submits only the documented withdrawal body, then displays backend status', async () => {
    mockSession(makeUser())
    const requests = []
    server.use(
      http.get(`${API}/bank/banks/`, () => HttpResponse.json([{ code: '058', name: 'Bank' }])),
      http.get(`${API}/bank/beneficiaries/`, () => HttpResponse.json([{ id: 8, bank_code: '058', bank_name: 'Bank', account_name_masked: 'Test A••', account_last4: '1234', status: 'active' }])),
      http.get(`${API}/wallet/withdrawals/`, () => HttpResponse.json({ next: null, previous: null, results: [] })),
      http.post(`${API}/wallet/withdrawals/quote/`, async ({ request }) => {
        requests.push({ path: new URL(request.url).pathname, body: await request.json() })
        return HttpResponse.json({ amount_kobo: 1234, fee_kobo: 50, total_debit_kobo: 1284, currency: 'NGN' })
      }),
      http.post(`${API}/wallet/withdrawals/`, async ({ request }) => {
        requests.push({ path: new URL(request.url).pathname, body: await request.json(), key: request.headers.get('Idempotency-Key') })
        return HttpResponse.json({ id: 77, state: 'initiated', amount_kobo: 1234, fee_kobo: 50, total_debit_kobo: 1284, beneficiary: { id: 8 } }, { status: 202 })
      }),
      http.get(`${API}/wallet/withdrawals/77/`, () => HttpResponse.json({ id: 77, state: 'processing', amount_kobo: 1234, fee_kobo: 50, total_debit_kobo: 1284, beneficiary: { id: 8, bank_name: 'Bank' }, provider_reference: 'W-77', created_at: '2026-11-28T10:00:00Z' }))
    )

    renderApp('/dashboard/send')
    await screen.findByRole('heading', { name: 'Withdraw to bank' }, { timeout: 5000 })
    await userEvent.selectOptions(await screen.findByLabelText(/^Verified beneficiary/), '8')
    fireEvent.change(screen.getByLabelText(/^Amount/), { target: { value: '12.34' } })
    await userEvent.click(screen.getByRole('button', { name: 'Get quote' }))
    expect(await screen.findByRole('dialog', { name: /Confirm withdrawal/ })).toBeInTheDocument()
    expect(within(screen.getByRole('dialog')).getByText('₦0.50')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))
    expect(await screen.findByRole('heading', { name: 'Withdrawal status' })).toBeInTheDocument()
    expect(await screen.findByText('In progress')).toBeInTheDocument()
    expect(requests).toEqual([
      { path: '/api/v1/wallet/withdrawals/quote/', body: { beneficiary_id: 8, amount_kobo: 1234 } },
      { path: '/api/v1/wallet/withdrawals/', body: { beneficiary_id: 8, amount_kobo: 1234 }, key: expect.any(String) },
    ])
    expect(requests[1].key).toMatch(/^[A-Za-z0-9._:-]{8,128}$/)
  })

  it('creates beneficiaries with an idempotency key and clears the account field after success', async () => {
    mockSession(makeUser())
    let submitted
    server.use(
      http.get(`${API}/bank/banks/`, () => HttpResponse.json([{ code: '058', name: 'Bank' }])),
      http.get(`${API}/bank/beneficiaries/`, () => HttpResponse.json([])),
      http.get(`${API}/wallet/withdrawals/`, () => HttpResponse.json({ next: null, previous: null, results: [] })),
      http.post(`${API}/bank/beneficiaries/`, async ({ request }) => {
        submitted = { body: await request.json(), key: request.headers.get('Idempotency-Key') }
        return HttpResponse.json({ state: 'pending_review', beneficiary: { id: 9, status: 'pending_review' }, resolved_account_name: 'Test Person' }, { status: 202 })
      })
    )
    renderApp('/dashboard/send')
    await screen.findByRole('heading', { name: 'Withdraw to bank' }, { timeout: 5000 })
    await userEvent.selectOptions(await screen.findByLabelText(/^Bank/), '058')
    fireEvent.change(screen.getByLabelText(/^Account number/), { target: { value: '0123456789' } })
    await userEvent.click(screen.getByRole('button', { name: 'Add beneficiary' }))
    await waitFor(() => expect(submitted?.body).toEqual({ bank_code: '058', account_number: '0123456789' }))
    expect(submitted.key).toMatch(/^[A-Za-z0-9._:-]{8,128}$/)
    expect(screen.getByLabelText(/^Account number/)).toHaveValue('')
    expect(await screen.findByText(/pending review/i)).toBeInTheDocument()
  })
})

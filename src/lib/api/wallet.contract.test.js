// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import { configureClient, getApiBase } from './client.js'
import { downloadStatement, getStatement, quoteWithdrawal, createWithdrawal } from './wallet.js'
import { saveBeneficiary } from './banks.js'

const API = getApiBase()

beforeEach(() => configureClient({ baseUrl: API }))

describe('contract API calls', () => {
  it('uses the statement route and exact required query names', async () => {
    let seen
    server.use(http.get(`${API}/wallet/statement/`, ({ request }) => {
      seen = new URL(request.url).searchParams
      return HttpResponse.json({ count: 0, lines: [] })
    }))
    await getStatement({ date_from: '2026-11-01', date_to: '2026-11-02' })
    expect(seen.get('date_from')).toBe('2026-11-01')
    expect(seen.get('date_to')).toBe('2026-11-02')
  })

  it('downloads the untouched backend CSV and reads its filename', async () => {
    server.use(http.get(`${API}/wallet/statement/`, () => new HttpResponse('original,csv', { headers: { 'Content-Disposition': 'attachment; filename="statement.csv"' } })))
    const result = await downloadStatement({ date_from: '2026-11-01', date_to: '2026-11-02' })
    expect(result.filename).toBe('statement.csv')
    expect(await result.blob.text()).toBe('original,csv')
  })

  it('sends exact quote, withdrawal and beneficiary bodies with idempotency headers', async () => {
    const seen = []
    server.use(
      http.post(`${API}/wallet/withdrawals/quote/`, async ({ request }) => {
        seen.push({ path: new URL(request.url).pathname, body: await request.json() })
        return HttpResponse.json({ amount_kobo: 100, fee_kobo: 5, total_debit_kobo: 105 })
      }),
      http.post(`${API}/wallet/withdrawals/`, async ({ request }) => {
        seen.push({ path: new URL(request.url).pathname, body: await request.json(), key: request.headers.get('Idempotency-Key') })
        return HttpResponse.json({ id: 1, state: 'initiated' }, { status: 202 })
      }),
      http.post(`${API}/bank/beneficiaries/`, async ({ request }) => {
        seen.push({ path: new URL(request.url).pathname, body: await request.json(), key: request.headers.get('Idempotency-Key') })
        return HttpResponse.json({ state: 'pending_review' }, { status: 202 })
      })
    )
    await quoteWithdrawal({ beneficiary_id: 3, amount_kobo: 100 })
    await createWithdrawal({ beneficiary_id: 3, amount_kobo: 100 }, { idempotencyKey: 'wd-12345678' })
    await saveBeneficiary({ bank_code: '058', account_number: '0123456789' }, { idempotencyKey: 'ben-12345678' })
    expect(seen).toEqual([
      { path: '/api/v1/wallet/withdrawals/quote/', body: { beneficiary_id: 3, amount_kobo: 100 } },
      { path: '/api/v1/wallet/withdrawals/', body: { beneficiary_id: 3, amount_kobo: 100 }, key: 'wd-12345678' },
      { path: '/api/v1/bank/beneficiaries/', body: { bank_code: '058', account_number: '0123456789' }, key: 'ben-12345678' },
    ])
  })
})

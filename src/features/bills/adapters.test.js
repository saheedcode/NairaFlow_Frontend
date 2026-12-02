import { describe, expect, it } from 'vitest'
import {
  awaitingToken,
  billAmountIssue,
  boundsFor,
  buildPayBody,
  buildQuoteBody,
  buildBeneficiaryBody,
  buildValidateBody,
  cleanMeter,
  currentBouquetOf,
  isQuoteUnsupported,
  kindMeta,
  kindOf,
  maskMeter,
  normalizeBillBeneficiaries,
  normalizeBillPayment,
  normalizeBillQuote,
  normalizeBouquets,
  normalizeCategories,
  normalizeProviders,
  normalizeValidation,
  recentBillsFrom,
  validationMessage,
} from './adapters.js'

const CATEGORY = { slug: 'electricity', label: 'Electricity', kind: 'electricity' }
const PROVIDER = { code: 'ikedc', name: 'Ikeja Electric' }

describe('categories', () => {
  it('keeps only enabled categories this build has a UI for; unsupported kinds are hidden, not "coming soon"', () => {
    const out = normalizeCategories({
      results: [
        { slug: 'electricity', name: 'Electricity' },
        { slug: 'cable_tv', name: 'Cable TV' },
        { slug: 'betting', name: 'Betting', enabled: false },
        { slug: 'remita', name: 'Government (Remita)', enabled: true },
        { slug: 'airtime', name: 'Airtime' },
        { slug: 'insurance', name: 'Insurance' },
      ],
    })
    expect(out.map((c) => c.slug)).toEqual(['electricity', 'cable_tv', 'remita'])
    expect(out.map((c) => c.kind)).toEqual(['electricity', 'cable', 'government'])
    expect(out.every((c) => c.supported)).toBe(true)
  })

  it('drops rows without a name or key and duplicates', () => {
    const out = normalizeCategories([{ slug: 'electricity', name: 'Electricity' }, { slug: 'electricity', name: 'Power' }, { name: 'No key' }, { slug: 'x' }, null])
    expect(out).toHaveLength(1)
  })

  it('kindOf classifies by slug or label', () => {
    expect(kindOf('Electricity')).toBe('electricity')
    expect(kindOf('cable_tv')).toBe('cable')
    expect(kindOf('Education PINs')).toBe('education')
    expect(kindOf('something else')).toBe('other')
  })
})

describe('providers', () => {
  it('lists enabled providers, keeps down ones visible-but-down, drops disabled ones', () => {
    const out = normalizeProviders({
      providers: [
        { code: 'ikedc', name: 'Ikeja Electric', min_amount_kobo: 100000, meter_types: ['prepaid', 'postpaid'] },
        { code: 'aedc', name: 'AEDC', status: 'down' },
        { code: 'phed', name: 'PHED', enabled: false },
        { code: 'ekedc', name: 'Eko', available: false },
      ],
    })
    expect(out.map((p) => p.code)).toEqual(['ikedc', 'aedc', 'ekedc'])
    expect(out.map((p) => p.down)).toEqual([false, true, true])
    expect(out[0].minKobo).toBe(100000)
    expect(out[1].variants).toEqual(['prepaid', 'postpaid'])
  })

  it('accepts only https logos', () => {
    const [a, b] = normalizeProviders([{ code: 'a', name: 'A', logo_url: 'http://x/y.png' }, { code: 'b', name: 'B', logo_url: 'https://x/y.png' }])
    expect(a.logoUrl).toBe('')
    expect(b.logoUrl).toBe('https://x/y.png')
  })
})

describe('validation', () => {
  it('needs a customer name: no name means NOT validated', () => {
    expect(normalizeValidation({ address: 'x' })).toBeNull()
    expect(normalizeValidation(null)).toBeNull()
  })

  it('reads name, address, limits and the optional validation id', () => {
    const v = normalizeValidation({ customer_name: 'ADA OBI', address: '12 Allen Ave', min_amount_kobo: 100000, max_amount_kobo: '50000000', validation_id: 'v-1' })
    expect(v).toEqual({ name: 'ADA OBI', address: '12 Allen Ave', customerId: '', variant: '', minKobo: 100000, maxKobo: 50000000, outstandingKobo: null, token: 'v-1', currentPlan: null, dueDate: '', bouquets: [] })
  })

  it('validation limits win over the provider limits', () => {
    expect(boundsFor({ minKobo: 100000, maxKobo: 9 }, { minKobo: 200000, maxKobo: null })).toEqual({ minKobo: 200000, maxKobo: 9 })
  })

  it('billAmountIssue enforces the minimum and maximum in kobo', () => {
    expect(billAmountIssue(50000, { minKobo: 100000 })).toEqual({ code: 'too_small', min: 100000 })
    expect(billAmountIssue(100000, { minKobo: 100000 })).toBeNull()
    expect(billAmountIssue(900, { maxKobo: 500 })).toEqual({ code: 'too_large', max: 500 })
    expect(billAmountIssue(null, { minKobo: 1 })).toBeNull()
  })

  it('cleanMeter keeps letters and digits only (max 20)', () => {
    expect(cleanMeter('45-001 234.567')).toBe('45001234567')
    expect(cleanMeter('1'.repeat(40))).toHaveLength(20)
  })

  it('validationMessage uses the backend wording for a rejected meter, and never blames the number for outages', () => {
    expect(validationMessage({ status: 422, code: 'validation_error', serverMessage: 'Meter not found' })).toBe('Meter not found')
    expect(validationMessage({ status: 400, code: 'validation_error', fields: { customer_id: 'Invalid meter' } })).toBe('Invalid meter')
    expect(validationMessage({ status: 0, isUnknownOutcome: true })).toMatch(/check your connection/i)
    expect(validationMessage({ status: 503, code: 'provider_unavailable' })).toMatch(/temporarily unavailable/i)
  })
})

describe('quote', () => {
  it('uses the backend fee and VAT lines and total as they are', () => {
    const q = normalizeBillQuote({ quote_id: 'q1', amount_kobo: 500000, fee_kobo: 10000, vat_kobo: 750, total_kobo: 510750, expires_at: '2099-01-01T00:00:00Z' })
    expect(q.totalKobo).toBe(510750)
    expect(q.lines).toEqual([{ key: 'fee', label: 'Service fee', kobo: 10000 }, { key: 'vat', label: 'VAT', kobo: 750 }])
    expect(q.quoteId).toBe('q1')
    expect(q.expiresAtMs).toBe(Date.parse('2099-01-01T00:00:00Z'))
  })

  it('prefers explicit line lists', () => {
    const q = normalizeBillQuote({ amount_kobo: 100, total_kobo: 130, fee_lines: [{ label: 'Disco fee', amount_kobo: 20 }], tax_lines: [{ label: 'VAT 7.5%', amount_kobo: 10 }] })
    expect(q.lines.map((l) => [l.label, l.kobo])).toEqual([['Disco fee', 20], ['VAT 7.5%', 10]])
  })

  it('a half-known quote is rejected so a fee is never invented', () => {
    expect(normalizeBillQuote({ amount_kobo: 100 })).toBeNull()
    expect(normalizeBillQuote({ total_kobo: 100 })).toBeNull()
    expect(normalizeBillQuote(null)).toBeNull()
  })

  it('knows when the backend simply has no quote endpoint', () => {
    expect(isQuoteUnsupported({ status: 404 })).toBe(true)
    expect(isQuoteUnsupported({ status: 501 })).toBe(true)
    expect(isQuoteUnsupported({ status: 422 })).toBe(false)
  })
})

describe('request bodies', () => {
  const args = { category: CATEGORY, provider: PROVIDER, variant: 'prepaid', customerId: '45001234567', amountKobo: 500000, validation: { token: 'v-1' }, quote: { quoteId: 'q1' } }

  it('validate body', () => {
    expect(buildValidateBody(args)).toEqual({ category: 'electricity', provider: 'ikedc', customer_id: '45001234567', meter_type: 'prepaid' })
  })
  it('quote body carries the validation id, integer kobo', () => {
    expect(buildQuoteBody(args)).toEqual({ category: 'electricity', provider: 'ikedc', customer_id: '45001234567', meter_type: 'prepaid', amount_kobo: 500000, validation_id: 'v-1' })
  })
  it('pay body adds the quote id only when there is one', () => {
    expect(buildPayBody(args).quote_id).toBe('q1')
    expect('quote_id' in buildPayBody({ ...args, quote: null })).toBe(false)
  })
})

describe('payment result', () => {
  const fallback = { categoryLabel: 'Electricity', providerName: 'Ikeja Electric', variant: 'prepaid', customerId: '45001234567', customerName: 'ADA OBI', address: '12 Allen Ave', amountKobo: 500000 }

  it('status is only ever the backend\'s: polled wins over the pay response', () => {
    const tx = normalizeBillPayment(fallback, { reference: 'NF-1', status: 'processing' }, { reference: 'NF-1', status: 'successful', provider_token: '1234-5678-9012-3456-7890' })
    expect(tx.status).toBe('successful')
    expect(tx.token).toBe('1234-5678-9012-3456-7890')
  })

  it('keeps the exact token string (no reformatting) and reads units', () => {
    const tx = normalizeBillPayment(fallback, { reference: 'NF-1', status: 'successful', metadata: { token: '0123 4567 8901', units: '33.4' } })
    expect(tx.token).toBe('0123 4567 8901')
    expect(tx.units).toBe('33.4')
  })

  it('falls back to what the user confirmed when the response is thin', () => {
    const tx = normalizeBillPayment(fallback, { reference: 'NF-1', status: 'processing' })
    expect(tx.customerName).toBe('ADA OBI')
    expect(tx.amountKobo).toBe(500000)
    expect(tx.totalKobo).toBeNull()
    expect(tx.feeLines).toEqual([])
  })

  it('fee/VAT/total are the backend\'s', () => {
    const tx = normalizeBillPayment(fallback, { reference: 'NF-1', status: 'successful', amount_kobo: 500000, fee_kobo: 10000, vat_kobo: 750, total_kobo: 510750 })
    expect(tx.feeLines).toEqual([{ key: 'fee', label: 'Service fee', kobo: 10000 }])
    expect(tx.taxLines).toEqual([{ key: 'vat', label: 'VAT', kobo: 750 }])
    expect(tx.totalKobo).toBe(510750)
  })

  it('"refunded" is only claimed when the backend says so', () => {
    expect(normalizeBillPayment(fallback, { status: 'failed' }).refunded).toBe(false)
    expect(normalizeBillPayment(fallback, { status: 'reversed' }).refunded).toBe(true)
    expect(normalizeBillPayment(fallback, { status: 'failed', reversal_reference: 'NF-R1' }).refunded).toBe(true)
  })

  it('awaitingToken: only a successful prepaid payment without a token', () => {
    expect(awaitingToken({ status: 'successful', variant: 'prepaid', token: '' })).toBe(true)
    expect(awaitingToken({ status: 'successful', variant: 'prepaid', token: '1' })).toBe(false)
    expect(awaitingToken({ status: 'successful', variant: 'postpaid', token: '' })).toBe(false)
    expect(awaitingToken({ status: 'processing', variant: 'prepaid', token: '' })).toBe(false)
  })

  it('maskMeter hides the middle of the meter number', () => {
    expect(maskMeter('45001234567')).toBe('4500 *** 4567')
    expect(maskMeter('12345')).toBe('12345')
  })
})

describe('recents', () => {
  it('lists only bill rows from the real history', () => {
    const out = recentBillsFrom({
      results: [
        { reference: 'A', type: 'airtime', status: 'successful', amount_kobo: 1 },
        { reference: 'B', type: 'electricity', status: 'successful', amount_kobo: 550000, provider_name: 'Ikeja Electric', created_at: '2026-11-27T18:20:00Z' },
        { reference: 'C', type: 'bank_transfer', status: 'successful', amount_kobo: 1 },
        { reference: 'D', type: 'cable_tv', status: 'processing', amount_kobo: 1500000 },
      ],
    })
    expect(out.map((r) => r.reference)).toEqual(['B', 'D'])
    expect(out[0].title).toBe('Electricity - Ikeja Electric')
    expect(out[1].title).toBe('Cable TV')
  })
})

describe('cable TV', () => {
  it('providers of a non-electricity category have no meter types', () => {
    const [d] = normalizeProviders({ providers: [{ code: 'dstv', name: 'DStv', meter_types: ['prepaid'] }] }, 'cable')
    expect(d.variants).toEqual([])
  })

  it('bouquets need a code, a name and a positive backend price', () => {
    const out = normalizeBouquets([
      { code: 'c', name: 'Compact', price_kobo: 1950000, validity: '1 month' },
      { code: 'p', name: 'Premium', amount_kobo: 4400000 },
      { code: 'x', name: 'No price' },
      { code: 'z', name: 'Zero', price_kobo: 0 },
      { name: 'No code', price_kobo: 100 },
      { code: 'c', name: 'Duplicate', price_kobo: 5 },
      { code: 'off', name: 'Off', price_kobo: 5, enabled: false },
    ])
    expect(out.map((b) => b.code)).toEqual(['c', 'p'])
    expect(out[0]).toEqual({ code: 'c', name: 'Compact', priceKobo: 1950000, validity: '1 month', description: '' })
  })

  it('providers carry their bouquets', () => {
    const [d] = normalizeProviders({ providers: [{ code: 'dstv', name: 'DStv', bouquets: [{ code: 'c', name: 'Compact', price_kobo: 100 }] }] }, 'cable')
    expect(d.bouquets).toHaveLength(1)
  })

  it('validation reads the current plan (string or object), due date and its own bouquets', () => {
    const a = normalizeValidation({ customer_name: 'CHIDI', current_plan: 'DStv Compact', due_date: '2026-12-05', bouquets: [{ code: 'c', name: 'DStv Compact', price_kobo: 100 }] })
    expect(a.currentPlan).toEqual({ code: '', name: 'DStv Compact' })
    expect(a.dueDate).toBe('2026-12-05')
    expect(a.bouquets).toHaveLength(1)
    const b = normalizeValidation({ customer_name: 'CHIDI', current_bouquet: { code: 'c', name: 'Compact' } })
    expect(b.currentPlan).toEqual({ code: 'c', name: 'Compact' })
    expect(normalizeValidation({ customer_name: 'CHIDI' }).currentPlan).toBeNull()
  })

  it('currentBouquetOf matches by code, then by name, else null (renew is then not offered)', () => {
    const list = normalizeBouquets([{ code: 'c', name: 'DStv Compact', price_kobo: 100 }, { code: 'p', name: 'DStv Premium', price_kobo: 200 }])
    expect(currentBouquetOf(list, { code: 'p', name: 'whatever' }).code).toBe('p')
    expect(currentBouquetOf(list, { code: '', name: 'dstv compact' }).code).toBe('c')
    expect(currentBouquetOf(list, { code: '', name: 'Unknown' })).toBeNull()
    expect(currentBouquetOf(list, null)).toBeNull()
  })

  it('cable bodies have no meter_type and carry the bouquet and subscription type', () => {
    const cable = { slug: 'cable_tv', label: 'Cable TV', kind: 'cable' }
    const bouquet = { code: 'c', name: 'Compact', priceKobo: 1950000 }
    const args = { category: cable, provider: { code: 'dstv' }, variant: '', customerId: '70123456789', amountKobo: 1950000, validation: null, bouquet, subscriptionType: 'renew', quote: { quoteId: 'q1' } }
    expect(buildValidateBody(args)).toEqual({ category: 'cable_tv', provider: 'dstv', customer_id: '70123456789' })
    expect(buildQuoteBody(args)).toEqual({ category: 'cable_tv', provider: 'dstv', customer_id: '70123456789', amount_kobo: 1950000, bouquet_code: 'c', subscription_type: 'renew' })
    expect(buildPayBody(args)).toEqual({ category: 'cable_tv', provider: 'dstv', customer_id: '70123456789', amount_kobo: 1950000, bouquet_code: 'c', subscription_type: 'renew', quote_id: 'q1' })
  })

  it('the payment result carries the plan and what the user confirmed', () => {
    const tx = normalizeBillPayment({ categoryLabel: 'Cable TV', idLabel: 'Smartcard / IUC number', planName: 'DStv Compact', subscriptionType: 'renew' }, { reference: 'R', status: 'processing' }, { status: 'successful', bouquet_name: 'DStv Compact (1 month)' })
    expect(tx.planName).toBe('DStv Compact (1 month)')
    expect(tx.subscriptionType).toBe('renew')
    expect(tx.idLabel).toBe('Smartcard / IUC number')
    expect(awaitingToken(tx)).toBe(false)
  })

  it('every supported kind has its own wording for the customer number', () => {
    expect(kindMeta('cable').verify).toBe('Verify smartcard')
    expect(kindMeta('electricity').idLabel).toBe('Meter number')
    expect(kindMeta('betting').idLabel).toBe('Betting account ID')
    expect(kindMeta('???').idLabel).toBe('Account number')
  })

  it('recents title any bill kind', () => {
    const out = recentBillsFrom({ results: [{ reference: 'A', type: 'cable_tv', status: 'successful', amount_kobo: 1, provider_name: 'DStv' }, { reference: 'B', type: 'betting', status: 'successful', amount_kobo: 2 }] })
    expect(out.map((r) => r.title)).toEqual(['Cable TV - DStv', 'Betting'])
  })
})

describe('saved beneficiaries', () => {
  it('keeps usable entries only, filtered to the category, with a masked fallback label', () => {
    const out = normalizeBillBeneficiaries(
      { results: [
        { id: 'b1', label: 'Mum DStv', customer_id: '70123456789', provider: 'dstv', customer_name: 'CHIDI', category: 'cable_tv' },
        { id: 'b2', customer_id: '70123456780', provider: 'dstv', category: 'cable_tv' },
        { id: 'b3', customer_id: '45001234567', provider: 'ikedc', category: 'electricity', meter_type: 'postpaid' },
        { customer_id: '70123456781', provider: 'dstv' },
        { id: 'b5', customer_id: '12', provider: 'dstv' },
      ] },
      'cable_tv'
    )
    expect(out.map((b) => b.id)).toEqual(['b1', 'b2'])
    expect(out[0].label).toBe('Mum DStv')
    expect(out[1].label).toBe('7012 *** 6780')
  })

  it('builds the save body from the validated customer', () => {
    expect(buildBeneficiaryBody({ category: { slug: 'cable_tv' }, provider: { code: 'dstv' }, variant: '', customerId: '70123456789', validation: { name: 'CHIDI' } })).toEqual({ category: 'cable_tv', provider: 'dstv', customer_id: '70123456789', customer_name: 'CHIDI' })
  })
})

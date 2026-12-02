import { describe, expect, it } from 'vitest'
import { balanceAfter, bpsToPercent, cleanNote, errorAction, exceedsBalance, initialsOf, looksResolvable, normalizeIdentifier, normalizeQuote, normalizeTransfer, recentRecipientsFrom } from './adapters.js'

describe('identifier', () => {
  it('compacts phone/wallet numbers and lower-cases emails', () => {
    expect(normalizeIdentifier(' 0803 123-4567 ')).toBe('08031234567')
    expect(normalizeIdentifier(' Ada@Mail.COM ')).toBe('ada@mail.com')
  })
  it('only calls the resolver for plausible identifiers', () => {
    for (const ok of ['0123456789', '08031234567', '+2348031234567', 'a@b.co']) expect(looksResolvable(ok)).toBe(true)
    for (const bad of ['', '123', 'abc', 'a@b', '12345678901234567']) expect(looksResolvable(bad)).toBe(false)
  })
  it('initials', () => {
    expect(initialsOf('Ada Obi')).toBe('AO')
    expect(initialsOf('A*** O**')).toBe('AO')
    expect(initialsOf('')).toBe('?')
  })
})

describe('quote', () => {
  const raw = { quote_id: 'q1', amount_kobo: 1000000, fee_kobo: 50000, total_kobo: 1050000, fee_rate_bps: 500, expires_at: '2030-01-01T00:00:00Z' }
  it('keeps the backend numbers exactly', () => {
    expect(normalizeQuote(raw)).toMatchObject({ quoteId: 'q1', amountKobo: 1000000, feeKobo: 50000, totalKobo: 1050000, ratePercent: '5' })
  })
  it('refuses a quote with a missing or non-integer fee (never shows a half-known fee)', () => {
    expect(normalizeQuote({ ...raw, fee_kobo: undefined })).toBeNull()
    expect(normalizeQuote({ ...raw, fee_kobo: 500.5 })).toBeNull()
  })
  it('bps to percent', () => {
    expect([500, 125, 50, 0, 1].map(bpsToPercent)).toEqual(['5', '1.25', '0.5', '0', '0.01'])
    expect(bpsToPercent(-1)).toBe('')
  })
  it('balance maths is integer-only and blocks when the total exceeds the balance', () => {
    expect(balanceAfter(5000000, 1050000)).toBe(3950000)
    expect(balanceAfter(null, 1)).toBeNull()
    expect(exceedsBalance(1049999, 1050000)).toBe(true)
    expect(exceedsBalance(1050000, 1050000)).toBe(false)
    expect(exceedsBalance(null, 1)).toBe(true)
  })
})

describe('normalizeTransfer', () => {
  it('polled data wins over the create response; status is the backend\'s', () => {
    const t = normalizeTransfer({ reference: 'R1', status: 'processing', amount_kobo: 100, recipient_name: 'A B' }, { status: 'successful', fee_kobo: 5, total_kobo: 105 })
    expect(t).toMatchObject({ reference: 'R1', status: 'successful', amountKobo: 100, feeKobo: 5, totalKobo: 105, recipientName: 'A B' })
  })
  it('null in, null out', () => expect(normalizeTransfer(null, undefined)).toBeNull())
})

describe('recent recipients', () => {
  const row = (o) => ({ type: 'wallet_transfer', direction: 'out', amount_kobo: 100, counterparty: { name: 'Ada Obi', wallet_number: '0123456789' }, ...o })
  it('derives distinct recipients from outgoing wallet transfers only', () => {
    const data = { results: [row({}), row({}), row({ type: 'bank_transfer', counterparty: { name: 'Bank Guy', wallet_number: '1' } }), row({ direction: 'in', counterparty: { name: 'Payer', wallet_number: '2' } }), row({ counterparty: { name: 'No Id' } })] }
    expect(recentRecipientsFrom(data).map((r) => r.name)).toEqual(['Ada Obi'])
  })
})

describe('misc', () => {
  it('cleanNote strips control characters and trims', () => {
    expect(cleanNote('  hi\u0000 there\n\n ')).toBe('hi there')
    expect(cleanNote('x'.repeat(100))).toHaveLength(60)
  })
  it('errorAction maps limit and funds errors to a shortcut', () => {
    expect(errorAction({ code: 'insufficient_funds' }).to).toBe('/dashboard/virtual')
    expect(errorAction({ code: 'daily_limit_exceeded' }).to).toBe('/dashboard/kyc')
    expect(errorAction({ code: 'recipient_not_found' })).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { beneficiariesUnsupported, digitsOnly, feeLinesFrom, filterBanks, isAccountNumber, lifecycleView, maskAccount, normalizeBankQuote, normalizeBankTransfer, normalizeBanks, normalizeBeneficiaries, normalizeHealth, normalizeResolvedAccount, readRecentBankCodes, rememberBankCode } from './adapters.js'

const mem = () => {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }
}

describe('account numbers', () => {
  it('validates 10 digits, strips everything else and masks all but the last 4', () => {
    expect(isAccountNumber('0123456789')).toBe(true)
    expect(isAccountNumber('012345678')).toBe(false)
    expect(isAccountNumber('01234567890')).toBe(false)
    expect(isAccountNumber('01234a6789')).toBe(false)
    expect(digitsOnly('01-23 45a6789999')).toBe('0123456789')
    expect(maskAccount('0123456789')).toBe('••••••6789')
  })
})

describe('banks', () => {
  it('normalises, de-duplicates and sorts; filters case-insensitively', () => {
    const banks = normalizeBanks({ results: [{ code: '058', name: 'Guaranty Trust Bank' }, { bank_code: '044', bank_name: 'Access Bank' }, { code: '044', name: 'dup' }, { name: 'no code' }] })
    expect(banks.map((b) => b.name)).toEqual(['Access Bank', 'Guaranty Trust Bank'])
    expect(filterBanks(banks, 'gtb')).toEqual([])
    expect(filterBanks(banks, 'ACCESS')).toHaveLength(1)
    expect(filterBanks(banks, '')).toHaveLength(2)
  })
  it('remembers at most 3 recent bank codes, newest first, without account data', () => {
    const st = mem()
    for (const c of ['1', '2', '3', '2', '4']) rememberBankCode(c, st)
    expect(readRecentBankCodes(st)).toEqual(['4', '2', '3'])
    expect(readRecentBankCodes({ getItem: () => { throw new Error('blocked') } })).toEqual([])
  })
})

describe('resolve + health', () => {
  it('needs an account name; a blank name is not usable', () => {
    expect(normalizeResolvedAccount({ account_name: 'ADA OBI' }, { bankCode: '058', accountNumber: '0123456789' })).toMatchObject({ accountName: 'ADA OBI', bankCode: '058', accountNumber: '0123456789' })
    expect(normalizeResolvedAccount({ account_name: '  ' })).toBeNull()
    expect(normalizeResolvedAccount(null)).toBeNull()
  })
  it('maps health to ok / degraded / unavailable and never blocks on missing data', () => {
    expect(normalizeHealth({ status: 'healthy' }).level).toBe('ok')
    expect(normalizeHealth({ status: 'degraded', message: 'x' })).toEqual({ level: 'degraded', message: 'x' })
    expect(normalizeHealth({ status: 'unavailable' }).level).toBe('unavailable')
    expect(normalizeHealth({ available: false }).level).toBe('unavailable')
    expect(normalizeHealth(undefined).level).toBe('ok')
    expect(normalizeHealth({ status: 'something-new' }).level).toBe('ok')
  })
})

describe('quote', () => {
  const base = { amount_kobo: 1000000, total_kobo: 1006156, expires_at: '2099-01-01T00:00:00Z' }
  it('keeps the backend fee lines and total exactly (flat fields)', () => {
    const q = normalizeBankQuote({ ...base, fee_kobo: 6156, platform_fee_kobo: 5000, provider_fee_kobo: 1075, vat_kobo: 81 })
    expect(q.lines).toEqual([{ label: 'Platform fee', kobo: 5000 }, { label: 'Transfer fee', kobo: 1075 }, { label: 'VAT', kobo: 81 }])
    expect(q.totalKobo).toBe(1006156)
    expect(q.feeKobo).toBe(6156)
  })
  it('accepts an itemised array and keeps zero lines', () => {
    const q = normalizeBankQuote({ ...base, fee_lines: [{ label: 'Platform fee', amount_kobo: 0 }, { label: 'NIP fee', amount_kobo: 5375 }] })
    expect(q.lines).toHaveLength(2)
    expect(q.feeKobo).toBeNull()
  })
  it('rejects a quote with no fee information or no total (never a half-known fee)', () => {
    expect(normalizeBankQuote(base)).toBeNull()
    expect(normalizeBankQuote({ amount_kobo: 1, fee_kobo: 1 })).toBeNull()
    expect(normalizeBankQuote({ ...base, fee_kobo: 'abc' })).toBeNull()
  })
  it('ignores non-integer money in lines', () => {
    expect(feeLinesFrom({ platform_fee_kobo: 12.5, vat_kobo: 3 })).toEqual([{ label: 'VAT', kobo: 3 }])
  })
})

describe('transfer result', () => {
  it('polled data wins and the receipt falls back to what the user chose; refunded only when the backend says so', () => {
    const fb = { bankName: 'GTBank', accountName: 'ADA OBI', accountNumber: '0123456789', narration: 'rent' }
    const t = normalizeBankTransfer(fb, { reference: 'R1', status: 'processing', amount_kobo: 100 }, { status: 'failed', failure_reason: 'Bank unavailable' })
    expect(t).toMatchObject({ reference: 'R1', status: 'failed', bankName: 'GTBank', accountName: 'ADA OBI', failureReason: 'Bank unavailable', refunded: false })
    expect(normalizeBankTransfer(fb, { status: 'reversed' }).refunded).toBe(true)
    expect(normalizeBankTransfer(fb, { status: 'failed', refunded: true }).refunded).toBe(true)
    expect(normalizeBankTransfer(fb, { status: 'failed', reversal_reference: 'RV1' }).refunded).toBe(true)
    expect(normalizeBankTransfer(fb, { session_id: 'S1' }).sessionId).toBe('S1')
    expect(normalizeBankTransfer(fb)).toBeNull()
  })
})

describe('lifecycle', () => {
  it('marks done / current / todo from the backend status only', () => {
    expect(lifecycleView('processing').steps.map((s) => s.state)).toEqual(['done', 'done', 'current'])
    expect(lifecycleView('initiated').steps.map((s) => s.state)).toEqual(['current', 'todo', 'todo'])
    expect(lifecycleView('successful').terminal).toBe('success')
    expect(lifecycleView('failed').terminal).toBe('failed')
    expect(lifecycleView('reversed').terminal).toBe('failed')
  })
})

describe('beneficiaries', () => {
  it('keeps only complete rows and detects an unsupported backend', () => {
    const list = normalizeBeneficiaries({ results: [{ id: 1, bank_code: '058', bank_name: 'GTBank', account_number: '0123456789', account_name: 'ADA OBI' }, { id: 2, bank_code: '058', account_number: '12', account_name: 'X' }] })
    expect(list).toHaveLength(1)
    expect(beneficiariesUnsupported({ status: 404 })).toBe(true)
    expect(beneficiariesUnsupported({ code: 'not_implemented' })).toBe(true)
    expect(beneficiariesUnsupported({ status: 500 })).toBe(false)
    expect(beneficiariesUnsupported(null)).toBe(false)
  })
})

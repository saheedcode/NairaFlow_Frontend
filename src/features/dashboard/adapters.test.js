import { describe, expect, it } from 'vitest'
import { buildOverview, hasMoreOf, hasMorePages, koboOrNull, listFrom, normalizeKyc, normalizeTransaction, normalizeWallet, usagePercent } from './adapters.js'

const NOW = new Date('2026-11-28T12:00:00Z')
const tx = (over = {}) => normalizeTransaction({ reference: 'NF-1', type: 'wallet_transfer', status: 'successful', direction: 'out', amount_kobo: 100000, created_at: '2026-11-28T10:00:00Z', ...over })

describe('koboOrNull', () => {
  it('accepts safe integers and digit strings only', () => {
    expect(koboOrNull(1050050)).toBe(1050050)
    expect(koboOrNull('1050050')).toBe(1050050)
    expect(koboOrNull(10.5)).toBeNull()
    expect(koboOrNull('10.50')).toBeNull()
    expect(koboOrNull(null)).toBeNull()
    expect(koboOrNull(Number.MAX_SAFE_INTEGER + 2)).toBeNull()
  })
})

describe('normalizeWallet', () => {
  const REAL = { balance_kobo: 24575000, balance_naira: '245750.00', currency: 'NGN', status: 'active', tier: 1, daily_outflow_kobo: 0, remaining_daily_limit_kobo: 5000000, limits: { daily_limit_kobo: 5000000, max_balance_kobo: 30000000, per_transaction_kobo: null } }
  it('reads the real contract fields', () => {
    expect(normalizeWallet(REAL)).toMatchObject({ balanceKobo: 24575000, balanceNaira: '245750.00', currency: 'NGN', status: 'active', active: true, frozen: false, tier: 1 })
    expect(normalizeWallet(REAL).limits.per_transaction_kobo).toBeNull()
  })
  it('any status other than active blocks money actions', () => {
    expect(normalizeWallet({ ...REAL, status: 'frozen' })).toMatchObject({ active: false, frozen: true, status: 'frozen' })
    expect(normalizeWallet({ ...REAL, status: 'suspended' })).toMatchObject({ active: false, frozen: true })
  })
  it('does not read wallet_number or is_mock (not in the contract)', () => {
    const w = normalizeWallet({ ...REAL, wallet_number: '0123', is_mock: true })
    expect(w).not.toHaveProperty('walletNumber')
    expect(w).not.toHaveProperty('isMock')
  })
  it('defaults the currency and tolerates a missing status', () => {
    expect(normalizeWallet({ balance_kobo: 500 })).toMatchObject({ currency: 'NGN', active: true })
  })
  it('a bad balance becomes null, never a wrong number', () => {
    expect(normalizeWallet({ balance_kobo: 'abc' }).balanceKobo).toBeNull()
    expect(normalizeWallet({ balance_kobo: 12.5 }).balanceKobo).toBeNull()
  })
  it('returns null for no data', () => {
    expect(normalizeWallet(undefined)).toBeNull()
  })
})

describe('normalizeWallet limits', () => {
  it('normalizes limits and today\'s usage to kobo; null per-transaction is a real answer', () => {
    const w = normalizeWallet({ balance_kobo: 1, daily_outflow_kobo: 100, remaining_daily_limit_kobo: 900, limits: { daily_limit_kobo: 1000, max_balance_kobo: 5000, per_transaction_kobo: null } })
    expect(w).toMatchObject({ dailyOutflowKobo: 100, remainingDailyKobo: 900, limits: { dailyLimitKobo: 1000, maxBalanceKobo: 5000, perTransactionKobo: null, perTransactionKnown: true } })
  })
  it('missing limits stay null, and an absent per_transaction key is "unknown"', () => {
    expect(normalizeWallet({ balance_kobo: 1 }).limits).toBeNull()
    expect(normalizeWallet({ balance_kobo: 1, limits: { daily_limit_kobo: 5 } }).limits.perTransactionKnown).toBe(false)
  })
})

describe('usagePercent', () => {
  it('is an integer 0-100, capped, and null when it cannot be computed', () => {
    expect(usagePercent(1000000, 5000000)).toBe(20)
    expect(usagePercent(999, 1000)).toBe(99)
    expect(usagePercent(9000000, 5000000)).toBe(100)
    expect(usagePercent(0, 5000000)).toBe(0)
    expect(usagePercent(100, 0)).toBeNull()
    expect(usagePercent(null, 100)).toBeNull()
    expect(usagePercent(-1, 100)).toBeNull()
  })
})

describe('normalizeKyc', () => {
  const m = (kobo) => ({ kobo, naira: String(kobo / 100) })
  const RAW = { tier: 1, tier_name: 'Starter', status: 'approved', verification: 'verified', limits: { daily_limit: m(5000000), max_balance: m(30000000), per_transaction: m(1000000) }, daily_outflow: m(100), remaining_daily_limit: m(4999900), next_tier: null }
  it('reads tier, name, status and verification', () => {
    expect(normalizeKyc(RAW)).toMatchObject({ tier: 1, tierName: 'Starter', status: 'approved', verification: 'verified', nextTier: null })
  })
  it('reads { kobo, naira } money objects from kyc/status/', () => {
    expect(normalizeKyc(RAW)).toMatchObject({ dailyLimitKobo: 5000000, maxBalanceKobo: 30000000, perTransactionKobo: 1000000, dailyOutflowKobo: 100, dailyRemainingKobo: 4999900 })
  })
  it('prefers wallet/ integers, and honours a null per-transaction limit from the wallet', () => {
    const w = { remaining_daily_limit_kobo: 7, daily_outflow_kobo: 3, limits: { daily_limit_kobo: 10, max_balance_kobo: 20, per_transaction_kobo: null } }
    expect(normalizeKyc(RAW, w)).toMatchObject({ dailyLimitKobo: 10, maxBalanceKobo: 20, perTransactionKobo: null, dailyRemainingKobo: 7, dailyOutflowKobo: 3 })
  })
  it('ignores non-money values and bad numbers', () => {
    expect(normalizeKyc({ tier: 1, limits: { daily_limit: 'lots', max_balance: { kobo: 1.5 } } })).toMatchObject({ dailyLimitKobo: null, maxBalanceKobo: null })
  })
  it('next_tier: object keeps only the fields present', () => {
    const k = normalizeKyc({ tier: 1, next_tier: { tier: 2, tier_name: 'Standard', limits: { daily_limit: m(20000000) } } })
    expect(k.nextTier).toEqual({ tier: 2, name: 'Standard', status: '', limits: { dailyLimitKobo: 20000000, maxBalanceKobo: null, perTransactionKobo: null, perTransactionKnown: false } })
  })
  it('next_tier: unknown shapes keep nothing invented', () => {
    expect(normalizeKyc({ tier: 1, next_tier: { weird: [1] } }).nextTier).toEqual({ tier: null, name: '', status: '', limits: null })
    expect(normalizeKyc({ tier: 1, next_tier: [] }).nextTier).toEqual({ tier: null, name: '', status: '', limits: null })
    expect(normalizeKyc({ tier: 1, next_tier: 2 }).nextTier).toMatchObject({ tier: 2 })
  })
  it('has no requirements field (the contract has none)', () => {
    expect(normalizeKyc({ tier: 1, requirements: ['BVN'] })).not.toHaveProperty('requirements')
  })
  it('verification may be an object; only its status is kept', () => {
    expect(normalizeKyc({ tier: 1, verification: { status: 'pending', secret: 'x' } }).verification).toBe('pending')
  })
  it('returns null for no data', () => {
    expect(normalizeKyc(undefined)).toBeNull()
  })
})

describe('normalizeTransaction', () => {
  const real = { id: 'tx-1', reference: 'NF-1', type: 'wallet_withdrawal', direction: 'out', amount_kobo: 250000, amount_naira: '2500.00', balance_after_kobo: 750000, description: 'Withdrawal to GTBank', status: 'successful', created_at: '2026-11-28T10:00:00Z' }
  it('reads the contract row: direction, description, kobo amounts', () => {
    expect(normalizeTransaction(real)).toMatchObject({ key: 'tx-1', id: 'tx-1', reference: 'NF-1', direction: 'out', amountKobo: 250000, balanceAfterKobo: 750000, title: 'Withdrawal to GTBank', status: 'successful' })
  })
  it('falls back to a readable type label when there is no description', () => {
    expect(normalizeTransaction({ ...real, description: '', type: 'airtime' }).title).toBe('Airtime purchase')
    expect(normalizeTransaction({ ...real, description: undefined, type: 'weird_new_type' }).title).toBe('Weird new type')
  })
  it('direction is only in or out; anything else stays null (no guessed sign)', () => {
    expect(normalizeTransaction({ ...real, direction: 'credit' }).direction).toBeNull()
    expect(normalizeTransaction({ ...real, direction: undefined }).direction).toBeNull()
    expect(normalizeTransaction({ ...real, direction: 'in' }).direction).toBe('in')
  })
  it('does not read guessed counterparty fields', () => {
    expect(normalizeTransaction({ ...real, description: '', counterparty: { name: 'Gift' }, counterparty_name: 'Gift' }).title).not.toMatch(/Gift/)
  })
})

describe('hasMorePages', () => {
  it('is true for a next link or a count above the rows returned', () => {
    expect(hasMorePages({ count: 250, next: 'http://x/?page=2', results: [1] })).toBe(true)
    expect(hasMorePages({ count: 250, next: null, results: [1] })).toBe(true)
  })
  it('is false when everything came back', () => {
    expect(hasMorePages({ count: 1, next: null, results: [1] })).toBe(false)
    expect(hasMorePages({ results: [] })).toBe(false)
    expect(hasMorePages(undefined)).toBe(false)
  })
})

describe('lists', () => {
  it('handles arrays, paginated objects and pagination hints', () => {
    expect(listFrom([1])).toEqual([1])
    expect(listFrom({ results: [2] })).toEqual([2])
    expect(listFrom(null)).toEqual([])
    expect(hasMoreOf({ results: [], next_cursor: 'x' })).toBe(true)
    expect(hasMoreOf({ results: [] })).toBe(false)
  })
})

describe('buildOverview', () => {
  it('sums only SUCCESSFUL transactions and counts every row in the window', () => {
    const o = buildOverview(
      [tx({ direction: 'in', amount_kobo: 5000000 }), tx({ amount_kobo: 2000000 }), tx({ status: 'failed', amount_kobo: 9900000 }), tx({ status: 'pending', direction: 'in', amount_kobo: 1 })],
      { days: 30, now: NOW }
    )
    expect(o.totals.inKobo).toBe(5000000n)
    expect(o.totals.outKobo).toBe(2000000n)
    expect(o.totals.count).toBe(4)
    expect(o.hasData).toBe(true)
    expect(o.days).toHaveLength(30)
    expect(o.days.at(-1)).toMatchObject({ key: '2026-11-28', income: 5000000, spent: 2000000, tick: true })
  })

  it('ignores rows outside the window and rows with no direction', () => {
    const o = buildOverview([tx({ created_at: '2026-09-01T10:00:00Z' }), tx({ type: 'mystery', direction: undefined })], { days: 30, now: NOW })
    expect(o.totals.count).toBe(1)
    expect(o.totals.outKobo).toBe(0n)
    expect(o.hasData).toBe(false)
  })

  it('does not lose precision on large totals (BigInt)', () => {
    const big = 9_000_000_000_000_000
    const o = buildOverview([tx({ amount_kobo: big }), tx({ amount_kobo: big })], { days: 30, now: NOW })
    expect(o.totals.outKobo).toBe(18_000_000_000_000_000n)
  })

  it('puts a late-evening UTC payment on the next Lagos day', () => {
    const o = buildOverview([tx({ created_at: '2026-11-27T23:30:00Z' })], { days: 30, now: NOW })
    expect(o.days.find((d) => d.key === '2026-11-28').spent).toBe(100000)
    expect(o.days.find((d) => d.key === '2026-11-27').spent).toBe(0)
  })
})

describe('buildOverview with a partial page', () => {
  const at = (iso, over = {}) => tx({ created_at: iso, ...over })
  it('charts only the days the fetched rows span (a missing day is unknown, not zero)', () => {
    const o = buildOverview([at('2026-11-20T10:00:00Z'), at('2026-11-28T10:00:00Z', { direction: 'in' })], { days: 30, now: NOW, partial: true })
    expect(o.days.map((d) => d.key)[0]).toBe('2026-11-20')
    expect(o.days.at(-1).key).toBe('2026-11-28')
    expect(o.days).toHaveLength(9)
    expect(o.covered).toEqual({ from: '2026-11-20', to: '2026-11-28' })
    expect(o.hasChart).toBe(true)
  })
  it('still shows all 30 days when the page is complete', () => {
    const o = buildOverview([at('2026-11-20T10:00:00Z')], { days: 30, now: NOW, partial: false })
    expect(o.days).toHaveLength(30)
  })
  it('has no chart when the rows span a single day (a line needs two points)', () => {
    const o = buildOverview([at('2026-11-28T08:00:00Z'), at('2026-11-28T09:00:00Z')], { days: 30, now: NOW, partial: true })
    expect(o.hasData).toBe(true)
    expect(o.hasChart).toBe(false)
  })
  it('has no chart when nothing was successful', () => {
    expect(buildOverview([at('2026-11-28T08:00:00Z', { status: 'reversed' })], { days: 30, now: NOW }).hasChart).toBe(false)
  })
})

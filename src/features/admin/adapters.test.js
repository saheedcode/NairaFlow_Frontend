import { describe, expect, it } from 'vitest'
import {
  COMMISSION_RULE_KEY, commissionApiParams, commissionFiltersFromParams, commissionParamsWithFilters, formatBps, normalizeCommission, normalizeRateHistory,
  normalizeRateRule, normalizeSeries, normalizeSummary, parsePercentToBps, seriesParams,
} from './adapters.js'
import { buildCommissionCsv } from './csv.js'

describe('basis points <-> percent', () => {
  it('formats bps as a percent without float maths', () => {
    expect(formatBps(500)).toBe('5%')
    expect(formatBps(750)).toBe('7.5%')
    expect(formatBps(25)).toBe('0.25%')
    expect(formatBps(0)).toBe('0%')
    expect(formatBps(10000)).toBe('100%')
    expect(formatBps('500')).toBe('5%')
    expect(formatBps(null)).toBe('—')
    expect(formatBps(-1)).toBe('—')
    expect(formatBps(1.5)).toBe('—')
  })

  it('parses typed percentages to integer bps', () => {
    expect(parsePercentToBps('5')).toEqual({ bps: 500, error: null })
    expect(parsePercentToBps('7.5%')).toEqual({ bps: 750, error: null })
    expect(parsePercentToBps('0.25')).toEqual({ bps: 25, error: null })
    expect(parsePercentToBps('.5')).toEqual({ bps: 50, error: null })
    expect(parsePercentToBps('0.07')).toEqual({ bps: 7, error: null }) // a float parse would give 7.000000000000001
    expect(parsePercentToBps('1.1')).toEqual({ bps: 110, error: null })
  })

  it('rejects bad input and enforces the allowed range', () => {
    expect(parsePercentToBps('').error).toBe('empty')
    expect(parsePercentToBps('abc').error).toBe('invalid')
    expect(parsePercentToBps('-1').error).toBe('invalid')
    expect(parsePercentToBps('1e2').error).toBe('invalid')
    expect(parsePercentToBps('5.555').error).toBe('too_many_decimals')
    expect(parsePercentToBps('0.5', { min: 100, max: 1000 }).error).toBe('too_small')
    expect(parsePercentToBps('12', { min: 100, max: 1000 }).error).toBe('too_large')
    expect(parsePercentToBps('10', { min: 100, max: 1000 })).toEqual({ bps: 1000, error: null })
    expect(parsePercentToBps('101').error).toBe('too_large')
  })
})

describe('normalizeSummary', () => {
  it('reads the six figures and the by-source breakdown as kobo', () => {
    const s = normalizeSummary({
      total_commission_kobo: 12500000, available_kobo: 9000000, pending_kobo: 3500000, withdrawn_kobo: 0, today_kobo: 150000, this_month_kobo: 4000000,
      by_source: [{ source: 'p2p_fee', amount_kobo: 8000000 }, { source: 'bank_transfer_fee', amount_kobo: 3000000 }, { source: 'vas_markup', amount_kobo: 1500000 }],
      updated_at: '2026-11-28T10:00:00Z',
    })
    expect(s).toMatchObject({ totalKobo: 12500000, availableKobo: 9000000, pendingKobo: 3500000, withdrawnKobo: 0, todayKobo: 150000, monthKobo: 4000000 })
    expect(s.sources.map((x) => x.label)).toEqual(['Wallet transfers', 'Bank transfers', 'Airtime, data & bills'])
  })

  it('a missing figure is null (shown as a dash), never 0 and never computed from the others', () => {
    const s = normalizeSummary({ total_commission_kobo: 100, available_kobo: 60 })
    expect(s.pendingKobo).toBeNull()
    expect(s.withdrawnKobo).toBeNull()
  })

  it('accepts by_source as an object and keeps unknown sources', () => {
    const s = normalizeSummary({ by_source: { p2p_fee: 5, card_fee: 7 } })
    expect(s.sources.map((x) => [x.code, x.kobo, x.label])).toEqual([['p2p_fee', 5, 'Wallet transfers'], ['card_fee', 7, 'Card fee']])
  })

  it('non-objects give null', () => {
    expect(normalizeSummary(null)).toBeNull()
    expect(normalizeSummary([])).toBeNull()
  })
})

describe('earnings series', () => {
  it('builds Lagos-calendar ranges', () => {
    const now = new Date('2026-11-28T10:00:00Z')
    expect(seriesParams('daily', now)).toEqual({ granularity: 'daily', from: '2026-10-30', to: '2026-11-28' })
    expect(seriesParams('monthly', now)).toEqual({ granularity: 'monthly', from: '2025-12-01', to: '2026-11-28' })
  })

  it('normalises, sorts and drops unusable points', () => {
    const pts = normalizeSeries({ results: [{ date: '2026-11-02', amount_kobo: 200 }, { date: '2026-11-01', amount_kobo: 100 }, { date: 'bad', amount_kobo: 5 }, { date: '2026-11-03' }] }, 'daily')
    expect(pts.map((p) => [p.key, p.kobo, p.label])).toEqual([['2026-11-01', 100, 'Nov 1'], ['2026-11-02', 200, 'Nov 2']])
    expect(normalizeSeries([{ month: '2026-10', commission_kobo: 9 }], 'monthly')[0]).toMatchObject({ key: '2026-10', label: 'Oct 2026', kobo: 9 })
  })
})

describe('commission filters', () => {
  it('round-trips through the URL and ignores junk', () => {
    const f = commissionFiltersFromParams(new URLSearchParams('from=2026-11-10&to=2026-11-01&status=failed&settlement=settled&reference=NF-1&sender=Ada&recipient=%20Bola%20'))
    expect(f).toEqual({ from: '2026-11-01', to: '2026-11-10', status: 'failed', settlement: 'settled', reference: 'NF-1', sender: 'Ada', recipient: 'Bola' })
    const sp = commissionParamsWithFilters(new URLSearchParams('keep=1'), f)
    expect(sp.get('keep')).toBe('1')
    expect(sp.get('sender')).toBe('Ada')
    expect(commissionFiltersFromParams(new URLSearchParams('status=hacked&settlement=nope&from=2026-13-40'))).toMatchObject({ status: '', settlement: '', from: '' })
  })

  it('sends Lagos-time bounds to the API and omits nothing it should send', () => {
    const p = commissionApiParams({ from: '2026-11-01', to: '2026-11-02', status: 'successful', settlement: 'pending', reference: 'NF', sender: 's', recipient: 'r' })
    expect(p.from).toBe('2026-11-01T00:00:00+01:00')
    expect(p.to).toBe('2026-11-02T23:59:59.999+01:00')
    expect(p).toMatchObject({ status: 'successful', settlement: 'pending', reference: 'NF', sender: 's', recipient: 'r' })
  })
})

describe('commission rows', () => {
  const RAW = { id: 7, reference: 'NF-9', sender: { name: 'Ada' }, recipient_name: 'Bola', amount_kobo: 1000000, rate_bps: 500, commission_kobo: 50000, total_debit_kobo: 1050000, status: 'Successful', settlement_status: 'pending', created_at: '2026-11-20T10:00:00Z' }
  it('reads backend figures without recomputing them', () => {
    expect(normalizeCommission(RAW)).toMatchObject({ key: '7', reference: 'NF-9', sender: 'Ada', recipient: 'Bola', transferKobo: 1000000, rateBps: 500, commissionKobo: 50000, totalDebitKobo: 1050000, status: 'successful', settlement: 'pending' })
    // the backend says total != transfer + commission here: we show what it says
    expect(normalizeCommission({ ...RAW, total_debit_kobo: 1 }).totalDebitKobo).toBe(1)
  })
  it('drops rows with no id or reference and tolerates a missing rate', () => {
    expect(normalizeCommission({ commission_kobo: 1 })).toBeNull()
    expect(normalizeCommission({ ...RAW, rate_bps: undefined }).rateBps).toBeNull()
  })
})

describe('commission rate rule + history', () => {
  it('finds the rule, reads value and range', () => {
    const rule = normalizeRateRule({ results: [{ key: 'other', value: 1 }, { key: COMMISSION_RULE_KEY, value: 500, min: 0, max: 1500, updated_at: '2026-11-01T00:00:00Z', updated_by: { email: 'a@x.com' } }] })
    expect(rule).toMatchObject({ key: COMMISSION_RULE_KEY, bps: 500, minBps: 0, maxBps: 1500, updatedBy: 'a@x.com' })
  })
  it('finds it inside rule groups and by a fallback key, and returns null when absent', () => {
    expect(normalizeRateRule([{ group: 'fees', rules: [{ key: 'p2p_commission_bps', value: '300' }] }])).toMatchObject({ key: 'p2p_commission_bps', bps: 300 })
    expect(normalizeRateRule({ results: [{ key: 'x', value: 1 }] })).toBeNull()
  })
  it('reads before/after from the audit log in several shapes', () => {
    const h = normalizeRateHistory({ results: [
      { id: 1, actor: { email: 'a@x.com' }, created_at: '2026-11-02T00:00:00Z', reason: 'Review', before: { value: 500 }, after: { value: 600 } },
      { id: 2, actor_email: 'b@x.com', old_value: 400, new_value: 500 },
    ] })
    expect(h[0]).toMatchObject({ actor: 'a@x.com', fromBps: 500, toBps: 600, reason: 'Review' })
    expect(h[1]).toMatchObject({ actor: 'b@x.com', fromBps: 400, toBps: 500 })
  })
})

describe('commission CSV', () => {
  it('neutralises formulas in customer-controlled names and prints decimals from kobo', () => {
    const csv = buildCommissionCsv([normalizeCommission({ id: 1, reference: 'NF-1', sender: '=HYPERLINK("http://evil")', recipient: '+1+1', amount_kobo: 1000050, rate_bps: 750, commission_kobo: 75004, total_debit_kobo: 1075054, status: 'successful', settlement_status: 'settled' })])
    const [head, row] = csv.split('\r\n')
    expect(head).toContain('"Commission (NGN)"')
    expect(row).toContain(`"'=HYPERLINK(""http://evil"")"`)
    expect(row).toContain(`"'+1+1"`)
    expect(row).toContain('"10000.50"')
    expect(row).toContain('"7.5%"')
    expect(row).toContain('"750.04"')
  })
})

describe('series duplicates', () => {
  it('keeps one bar per period (first wins) instead of merging amounts', () => {
    const pts = normalizeSeries([{ date: '2026-11-01', amount_kobo: 100 }, { date: '2026-11-15', amount_kobo: 200 }], 'monthly')
    expect(pts).toHaveLength(1)
    expect(pts[0].kobo).toBe(100)
  })
})

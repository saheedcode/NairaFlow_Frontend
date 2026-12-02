import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PAGE_SIZE, EMPTY_FILTERS, RANGE_ERROR, activePresetId, amountView, apiParamsFromFilters, datePresets, filtersFromParams, hasActiveFilters,
  isDayKey, isInFlight, listStateFromParams, normalizeDetail, normalizeEvents, normalizeRow, normalizeRows, pageFromParams, pageSizeFromParams,
  paramsWithList, rangeErrorOf, rangeText, totalCountOf, typeOptions, walletListParams,
} from './adapters.js'

const sp = (q) => new URLSearchParams(q)

describe('filters <-> URL', () => {
  it('reads every contract filter, plus page and page size', () => {
    expect(listStateFromParams(sp('direction=out&type=airtime&status=reversed&date_from=2026-11-01&date_to=2026-11-28&page=3&page_size=50'))).toEqual({
      filters: { direction: 'out', type: 'airtime', status: 'reversed', date_from: '2026-11-01', date_to: '2026-11-28' },
      page: 3,
      pageSize: 50,
    })
  })

  it('an empty query string is the unfiltered first page of 20', () => {
    expect(listStateFromParams(sp(''))).toEqual({ filters: EMPTY_FILTERS, page: 1, pageSize: DEFAULT_PAGE_SIZE })
  })

  it('ignores unknown or malformed values (the URL is user-editable)', () => {
    expect(filtersFromParams(sp('direction=sideways&type=a%20b%3Cscript%3E&status=failed&date_from=yesterday&date_to=2026-02-31'))).toEqual(EMPTY_FILTERS)
    expect(filtersFromParams(sp(`type=${'a'.repeat(41)}`)).type).toBe('')
  })

  it('only successful and reversed are valid statuses (the old six-status list is gone)', () => {
    for (const s of ['initiated', 'pending_authorization', 'processing', 'failed']) expect(filtersFromParams(sp(`status=${s}`)).status).toBe('')
    for (const s of ['successful', 'reversed']) expect(filtersFromParams(sp(`status=${s}`)).status).toBe(s)
  })

  it('a type value is accepted as a plain token, whatever it is', () => {
    expect(filtersFromParams(sp('type=wallet_transfer')).type).toBe('wallet_transfer')
    expect(filtersFromParams(sp('type=bank-withdrawal.v2')).type).toBe('bank-withdrawal.v2')
  })

  it('page must be a whole number from 1; anything else is page 1', () => {
    expect(pageFromParams(sp('page=7'))).toBe(7)
    for (const bad of ['0', '-1', '1.5', 'abc', '', '99999999999']) expect(pageFromParams(sp(`page=${bad}`))).toBe(1)
  })

  it('page size is 20, 50 or 100; anything else is 20', () => {
    for (const n of [20, 50, 100]) expect(pageSizeFromParams(sp(`page_size=${n}`))).toBe(n)
    for (const bad of ['10', '101', '0', 'x', '']) expect(pageSizeFromParams(sp(`page_size=${bad}`))).toBe(20)
  })

  it('does NOT swap a reversed range: both dates are kept so the page can report it', () => {
    const f = filtersFromParams(sp('date_from=2026-11-28&date_to=2026-11-01'))
    expect(f).toMatchObject({ date_from: '2026-11-28', date_to: '2026-11-01' })
    expect(rangeErrorOf(f)).toBe(RANGE_ERROR)
  })

  it('rangeErrorOf: fine when ordered, equal, or only one end is set', () => {
    expect(rangeErrorOf({ date_from: '2026-11-01', date_to: '2026-11-28' })).toBe('')
    expect(rangeErrorOf({ date_from: '2026-11-01', date_to: '2026-11-01' })).toBe('')
    expect(rangeErrorOf({ date_from: '2026-11-28', date_to: '' })).toBe('')
    expect(rangeErrorOf({ date_from: '', date_to: '2026-11-01' })).toBe('')
  })

  it('writes the state back, drops empty values, page 1 and the default page size, and keeps unrelated params', () => {
    const next = paramsWithList(sp('status=reversed&other=1'), { filters: { ...EMPTY_FILTERS, direction: 'in', type: 'airtime' }, page: 1, pageSize: 20 })
    expect(next.get('direction')).toBe('in')
    expect(next.get('type')).toBe('airtime')
    expect(next.has('status')).toBe(false)
    expect(next.has('page')).toBe(false)
    expect(next.has('page_size')).toBe(false)
    expect(next.get('other')).toBe('1')
  })

  it('writes page and page size when they are not the defaults', () => {
    const next = paramsWithList(sp(''), { filters: EMPTY_FILTERS, page: 4, pageSize: 100 })
    expect(next.toString()).toBe('page=4&page_size=100')
  })

  it('drops params from the old page (search, from, to, reference, cursor)', () => {
    const next = paramsWithList(sp('search=ada&from=2026-11-01&to=2026-11-02&reference=NF-1&cursor=x&status=successful'), { filters: { ...EMPTY_FILTERS, status: 'successful' } })
    expect(next.toString()).toBe('status=successful')
  })

  it('round trip: state -> URL -> state', () => {
    const state = { filters: { direction: 'out', type: 'transfer', status: 'successful', date_from: '2026-11-01', date_to: '2026-11-28' }, page: 2, pageSize: 50 }
    expect(listStateFromParams(paramsWithList(sp(''), state))).toEqual(state)
  })

  it('hasActiveFilters', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
    for (const k of Object.keys(EMPTY_FILTERS)) expect(hasActiveFilters({ ...EMPTY_FILTERS, [k]: 'x' })).toBe(true)
  })

  it('isDayKey rejects impossible dates', () => {
    expect(isDayKey('2026-11-28')).toBe(true)
    expect(isDayKey('2026-02-30')).toBe(false)
    expect(isDayKey('2026-1-1')).toBe(false)
  })
})

describe('API params (wallet/transactions/)', () => {
  it('sends only the filters that are set, with plain day keys and the contract names', () => {
    expect(walletListParams({ direction: 'out', type: 'airtime', status: 'reversed', date_from: '2026-11-01', date_to: '2026-11-28' })).toEqual({
      direction: 'out', type: 'airtime', status: 'reversed', date_from: '2026-11-01', date_to: '2026-11-28',
    })
    expect(walletListParams(EMPTY_FILTERS)).toEqual({})
    expect(walletListParams({ ...EMPTY_FILTERS, status: 'successful' })).toEqual({ status: 'successful' })
  })

  it('never sends a search or cursor parameter', () => {
    const keys = Object.keys(walletListParams({ ...EMPTY_FILTERS, direction: 'in', type: 't', status: 'successful', date_from: '2026-11-01', date_to: '2026-11-02' }))
    expect(keys).not.toContain('q')
    expect(keys).not.toContain('search')
    expect(keys).not.toContain('cursor')
  })

  it('legacy Lagos-bound helper (still used by the admin commission screens until they are removed)', () => {
    expect(apiParamsFromFilters({ type: 'airtime', status: 'failed', from: '2026-11-01', to: '2026-11-28', search: 'ada' })).toEqual({
      type: 'airtime', status: 'failed', from: '2026-11-01T00:00:00+01:00', to: '2026-11-28T23:59:59.999+01:00', q: 'ada',
    })
  })
})

describe('type options', () => {
  it('is "All types" plus the types seen, as readable labels, without duplicates', () => {
    expect(typeOptions(['airtime', 'wallet_transfer', 'airtime', ''])).toEqual([
      { value: '', label: 'All types' },
      { value: 'airtime', label: 'Airtime purchase' },
      { value: 'wallet_transfer', label: 'Wallet transfer' },
    ])
  })
  it('keeps the type from the URL even if no row has shown it yet', () => {
    expect(typeOptions([], 'mystery_type').map((o) => o.value)).toEqual(['', 'mystery_type'])
    expect(typeOptions(['mystery_type'], 'mystery_type')).toHaveLength(2)
  })
  it('has no hardcoded list: with nothing seen there is only "All types"', () => {
    expect(typeOptions([])).toEqual([{ value: '', label: 'All types' }])
  })
})

describe('rangeText', () => {
  it('first page', () => expect(rangeText({ page: 1, pageSize: 20, shown: 20, count: 87 })).toBe('Showing 1\u201320 of 87 transactions'))
  it('last, partial page', () => expect(rangeText({ page: 5, pageSize: 20, shown: 7, count: 87 })).toBe('Showing 81\u201387 of 87 transactions'))
  it('a single row', () => expect(rangeText({ page: 1, pageSize: 20, shown: 1, count: 1 })).toBe('Showing 1 of 1 transaction'))
  it('unknown count', () => expect(rangeText({ page: 2, pageSize: 50, shown: 50, count: null })).toBe('Showing 51\u2013100'))
  it('nothing shown', () => expect(rangeText({ page: 1, pageSize: 20, shown: 0, count: 0 })).toBe(''))
})

describe('date presets (Lagos calendar)', () => {
  // 23:30 UTC on Nov 28 is already 00:30 on Nov 29 in Lagos.
  const now = new Date('2026-11-28T23:30:00Z')
  it('"Today" is the Lagos day, not the UTC day', () => {
    const today = datePresets(now).find((p) => p.id === 'today')
    expect(today).toMatchObject({ from: '2026-11-29', to: '2026-11-29' })
  })
  it('last 7 days spans 7 calendar days including today', () => {
    expect(datePresets(now).find((p) => p.id === '7d')).toMatchObject({ from: '2026-11-23', to: '2026-11-29' })
  })
  it('marks the matching preset, and "all" when there is no range', () => {
    expect(activePresetId({ from: '2026-11-29', to: '2026-11-29' }, now)).toBe('today')
    expect(activePresetId({ from: '', to: '' }, now)).toBe('all')
    expect(activePresetId({ from: '2026-01-01', to: '2026-01-02' }, now)).toBeNull()
  })
})

describe('rows', () => {
  it('reads a contract row: kobo amounts, balance after, description, direction', () => {
    const r = normalizeRow({ id: 7, reference: 'NF-7', type: 'wallet_transfer', direction: 'in', amount_kobo: 250050, amount_naira: '2500.50', balance_after_kobo: 9250050, balance_after_naira: '92500.50', description: 'From Ada', status: 'reversed', created_at: '2026-11-20T10:00:00Z' })
    expect(r).toMatchObject({ id: '7', reference: 'NF-7', direction: 'in', amountKobo: 250050, balanceAfterKobo: 9250050, title: 'From Ada', status: 'reversed' })
  })
  it('normalizeRows reads the results array of a page and drops non-objects', () => {
    expect(normalizeRows([{ reference: 'a', amount_kobo: 1 }, null, 'x', { reference: 'b', amount_kobo: 2 }]).map((r) => r.reference)).toEqual(['a', 'b'])
    expect(normalizeRows(undefined)).toEqual([])
  })
  it('reads kobo amounts, fee and counterparty', () => {
    const r = normalizeRow({ reference: 'NF-1', type: 'transfer', direction: 'out', status: 'successful', amount_kobo: 1000000, fee_kobo: 50000, counterparty: { name: 'Bola Ade' }, created_at: '2026-11-20T10:00:00Z' })
    expect(r).toMatchObject({ reference: 'NF-1', amountKobo: 1000000, feeKobo: 50000, counterparty: 'Bola Ade', direction: 'out' })
  })
  it('a bad amount becomes null (rendered as a dash), never a wrong number', () => {
    expect(normalizeRow({ reference: 'x', amount_kobo: '10.5' }).amountKobo).toBeNull()
    expect(normalizeRow({ reference: 'x', amount_kobo: 1.5 }).amountKobo).toBeNull()
  })
  it('totalCountOf reads count when present', () => {
    expect(totalCountOf({ count: 48, results: [] })).toBe(48)
    expect(totalCountOf({ results: [] })).toBeNull()
    expect(totalCountOf([])).toBeNull()
  })
  it('in-flight statuses', () => {
    expect(['initiated', 'pending_authorization', 'processing'].every(isInFlight)).toBe(true)
    expect(['successful', 'failed', 'reversed'].some(isInFlight)).toBe(false)
  })
})

describe('amountView', () => {
  it('signs and colours only successful rows', () => {
    expect(amountView({ status: 'successful', direction: 'in' })).toMatchObject({ sign: '+', tone: 'in', sr: 'Credit, ' })
    expect(amountView({ status: 'successful', direction: 'out' })).toMatchObject({ sign: '-', tone: 'out', sr: 'Debit, ' })
  })
  it('pending, failed and reversed amounts stay neutral (no money moved)', () => {
    for (const status of ['processing', 'failed', 'reversed', 'initiated', 'pending_authorization']) {
      expect(amountView({ status, direction: 'out' })).toMatchObject({ sign: '', tone: 'neutral' })
    }
  })
  it('unknown direction is never given a sign', () => {
    expect(amountView({ status: 'successful', direction: null })).toMatchObject({ sign: '', tone: 'neutral' })
  })
})

describe('normalizeDetail', () => {
  const raw = {
    reference: 'NF-9', type: 'electricity', direction: 'out', status: 'successful', amount_kobo: 500000, fee_kobo: 10000, total_kobo: 520000,
    fee_lines: [{ label: 'Service fee', amount_kobo: 7500 }, { label: 'VAT', amount_kobo: 2500 }],
    provider_token: '1234-5678-9012-3456', provider_reference: 'PRV-9',
    counterparty: { name: 'Ikeja Electric', account_number: '0123456789' },
    events: [
      { status: 'successful', created_at: '2026-11-20T10:00:05Z' },
      { status: 'initiated', created_at: '2026-11-20T10:00:00Z' },
      { status: 'processing', created_at: '2026-11-20T10:00:02Z', message: 'Sent to provider' },
    ],
  }
  it('uses the backend fee lines and total exactly', () => {
    const d = normalizeDetail(raw)
    expect(d.feeLines.map((l) => [l.label, l.kobo])).toEqual([['Service fee', 7500], ['VAT', 2500]])
    expect(d.totalKobo).toBe(520000)
  })
  it('falls back to a single Fee line only when there is no breakdown, and none for a zero fee', () => {
    expect(normalizeDetail({ reference: 'a', fee_kobo: 50000 }).feeLines).toEqual([{ key: 'fee-0', label: 'Fee', kobo: 50000 }])
    expect(normalizeDetail({ reference: 'a', fee_kobo: 0 }).feeLines).toEqual([])
  })
  it('never computes a total the backend did not send', () => {
    expect(normalizeDetail({ reference: 'a', amount_kobo: 100, fee_kobo: 5 }).totalKobo).toBeNull()
  })
  it('reads VAT/tax lines and a flat vat_kobo', () => {
    expect(normalizeDetail({ reference: 'a', tax_lines: [{ label: 'VAT 7.5%', amount_kobo: 750 }] }).taxLines).toHaveLength(1)
    expect(normalizeDetail({ reference: 'a', vat_kobo: 750 }).taxLines).toEqual([{ key: 'vat-0', label: 'VAT', kobo: 750 }])
  })
  it('exposes the electricity token and masks the account number', () => {
    const d = normalizeDetail(raw)
    expect(d.token).toBe('1234-5678-9012-3456')
    expect(d.party.accountNumberMasked).toBe('••••••6789')
    expect(JSON.stringify(d.party)).not.toContain('0123456789')
  })
  it('finds the reversal reference in either shape', () => {
    expect(normalizeDetail({ reference: 'a', reversal_reference: 'RV-1' }).reversalReference).toBe('RV-1')
    expect(normalizeDetail({ reference: 'a', reversal: { reference: 'RV-2' } }).reversalReference).toBe('RV-2')
  })
  it('orders the timeline oldest first and does not invent steps', () => {
    expect(normalizeDetail(raw).events.map((e) => e.status)).toEqual(['initiated', 'processing', 'successful'])
    expect(normalizeDetail({ reference: 'a', status: 'successful' }).events).toEqual([])
  })
  it('keeps backend order when timestamps are missing', () => {
    expect(normalizeEvents([{ status: 'initiated' }, { status: 'processing' }]).map((e) => e.status)).toEqual(['initiated', 'processing'])
  })
  it('garbage in, null out', () => {
    expect(normalizeDetail(null)).toBeNull()
    expect(normalizeDetail('x')).toBeNull()
  })
})

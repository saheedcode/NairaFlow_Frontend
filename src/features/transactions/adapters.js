// Turns wallet/transactions/ rows into the shapes the Transactions screen renders, and maps the URL query string <->
// filters <-> API params.
//
// Contract (docs/FRONTEND-API-ROUTES.md): GET wallet/transactions/ takes direction (in|out), type, status (successful|reversed),
// date_from, date_to, page and page_size (default 20, max 100) and returns { count, next, previous, results }. Row: { id,
// reference, type, direction, amount_kobo, amount_naira, balance_after_kobo, balance_after_naira, description, status,
// created_at }. There is no text search and no cursor pagination on this route.
// Money is integer kobo. The client only DISPLAYS what the backend returned: fees, totals and statuses are never computed.
// There is no detail endpoint: the Transactions page opens a dialog from the fetched row (TransactionPanel.jsx).
// normalizeDetail and normalizeEvents below describe the old guessed detail endpoint. Only the dispute screens still use
// them; they are deleted together with those screens in Part 37.
import { koboOrNull, listFrom, normalizeTransaction, typeLabel } from '../dashboard/adapters.js'
import { maskAccount } from '../bank/adapters.js'
import { lastDayKeys, lagosDayKey } from '../../lib/dates.js'
import { isTerminalStatus } from '../../lib/statuses.js'

export { hasMoreOf, listFrom } from '../dashboard/adapters.js'

const str = (v) => (v === null || v === undefined ? '' : String(v))
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null)

// ---------- filters <-> URL <-> API ----------
export const DIRECTION_OPTIONS = [
  { value: '', label: 'All directions' },
  { value: 'in', label: 'Money in' },
  { value: 'out', label: 'Money out' },
]
export const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'successful', label: 'Successful' },
  { value: 'reversed', label: 'Reversed' },
]
export const PAGE_SIZES = [20, 50, 100]
export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE = 100_000
export const RANGE_ERROR = '"From" must be on or before "To".'

const DIRECTIONS = DIRECTION_OPTIONS.map((o) => o.value).filter(Boolean)
const STATUSES = STATUS_OPTIONS.map((o) => o.value).filter(Boolean)
/** `type` values are not documented, so any short token is accepted; the backend decides whether it matches anything. */
const TYPE_PATTERN = /^[A-Za-z0-9_.-]{1,40}$/
/** Params used by earlier versions of this page. They are dropped the next time the URL is written. */
const LEGACY_PARAMS = ['search', 'from', 'to', 'reference', 'cursor']

/** Longest search text other screens still accept (admin commissions). The Transactions page has no text search. */
export const SEARCH_MAX = 64

/** "YYYY-MM-DD" that is a real calendar day. */
export function isDayKey(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

export const EMPTY_FILTERS = Object.freeze({ direction: '', type: '', status: '', date_from: '', date_to: '' })

/** URLSearchParams -> sanitised filters. Anything unknown or malformed is ignored (the URL is user-editable). */
export function filtersFromParams(sp) {
  const direction = sp.get('direction') || ''
  const type = sp.get('type') || ''
  const status = sp.get('status') || ''
  const from = sp.get('date_from') || ''
  const to = sp.get('date_to') || ''
  return {
    direction: DIRECTIONS.includes(direction) ? direction : '',
    type: TYPE_PATTERN.test(type) ? type : '',
    status: STATUSES.includes(status) ? status : '',
    date_from: isDayKey(from) ? from : '',
    date_to: isDayKey(to) ? to : '',
  }
}

/** Whole page number 1..MAX_PAGE, else 1. */
export function pageFromParams(sp) {
  const raw = sp.get('page')
  if (!raw || !/^[1-9]\d{0,5}$/.test(raw)) return 1
  return Math.min(Number(raw), MAX_PAGE)
}

/** 20, 50 or 100, else 20. */
export function pageSizeFromParams(sp) {
  const n = Number(sp.get('page_size'))
  return PAGE_SIZES.includes(n) ? n : DEFAULT_PAGE_SIZE
}

/** Everything the list needs from the URL, sanitised. */
export const listStateFromParams = (sp) => ({ filters: filtersFromParams(sp), page: pageFromParams(sp), pageSize: pageSizeFromParams(sp) })

/**
 * Write the list state into a copy of `base`, leaving unrelated params alone. Empty values, page 1 and the default page
 * size are removed so a clean URL stays clean; params from older versions of this page are dropped.
 */
export function paramsWithList(base, { filters, page = 1, pageSize = DEFAULT_PAGE_SIZE }) {
  const next = new URLSearchParams(base)
  for (const k of LEGACY_PARAMS) next.delete(k)
  const set = (key, v) => (v ? next.set(key, v) : next.delete(key))
  set('direction', filters.direction)
  set('type', filters.type)
  set('status', filters.status)
  set('date_from', filters.date_from)
  set('date_to', filters.date_to)
  set('page', page > 1 ? String(page) : '')
  set('page_size', pageSize !== DEFAULT_PAGE_SIZE ? String(pageSize) : '')
  return next
}

export const hasActiveFilters = (f) => Boolean(f.direction || f.type || f.status || f.date_from || f.date_to)

/** '' when the range is fine, else the message to show. Both ends are optional; the same day on both ends is fine. */
export const rangeErrorOf = (f) => (f.date_from && f.date_to && f.date_from > f.date_to ? RANGE_ERROR : '')

/** Filters -> the query object for wallet/transactions/ (page and page_size are added by the pagination helper). Empty filters are left out. */
export function walletListParams(f) {
  const out = {}
  for (const k of ['direction', 'type', 'status', 'date_from', 'date_to']) if (f[k]) out[k] = f[k]
  return out
}

/**
 * Type dropdown: "All types" plus every type seen in loaded rows (kept while the page is open) and the one in the URL.
 * There is no hardcoded list because the contract does not document the type values.
 * @param {Iterable<string>} seen
 * @param {string} [selected]
 */
export function typeOptions(seen, selected = '') {
  const all = new Set([...seen].filter(Boolean))
  if (selected) all.add(selected)
  const options = [...all].sort((a, b) => typeLabel(a).localeCompare(typeLabel(b)) || a.localeCompare(b)).map((value) => ({ value, label: typeLabel(value) }))
  return [{ value: '', label: 'All types' }, ...options]
}

/** "Showing 21-40 of 87 transactions", or '' when nothing is shown. `count` may be unknown (null). */
export function rangeText({ page, pageSize, shown, count }) {
  if (!shown) return ''
  const start = (page - 1) * pageSize + 1
  const end = start + shown - 1
  const range = start === end ? `${start}` : `${start}\u2013${end}`
  return count === null || count === undefined ? `Showing ${range}` : `Showing ${range} of ${count} transaction${count === 1 ? '' : 's'}`
}

// ---------- legacy range helpers ----------
// Lagos is UTC+1 all year (no daylight saving), so a Lagos calendar day is exactly [00:00+01:00, 23:59:59.999+01:00].
const LAGOS_OFFSET = '+01:00'

/**
 * Old-style filters ({ type, status, from, to, search }) -> Lagos-time bounds. Only the admin commission screens still call
 * this (they are removed in Parts 35-38). The wallet transaction list sends plain `date_from` / `date_to` day keys instead.
 */
export function apiParamsFromFilters(f) {
  return {
    type: f.type,
    status: f.status,
    from: f.from ? `${f.from}T00:00:00${LAGOS_OFFSET}` : '',
    to: f.to ? `${f.to}T23:59:59.999${LAGOS_OFFSET}` : '',
    q: f.search,
  }
}

/** Quick date ranges, computed on the Lagos calendar. */
export function datePresets(now = new Date()) {
  const today = lagosDayKey(now)
  const back = (n) => lastDayKeys(n, now)[0]
  return [
    { id: 'today', label: 'Today', from: today, to: today },
    { id: '7d', label: 'Last 7 days', from: back(7), to: today },
    { id: '30d', label: 'Last 30 days', from: back(30), to: today },
    { id: 'all', label: 'All time', from: '', to: '' },
  ]
}

/** Which preset (if any) matches the current range, so its button can show as selected. Takes { from, to }. */
export const activePresetId = (range, now = new Date()) => datePresets(now).find((p) => p.from === range.from && p.to === range.to)?.id ?? null

// ---------- rows ----------
export const isInFlight = (status) => Boolean(status) && !isTerminalStatus(status)

const nameOf = (c) => (typeof c === 'string' ? c : obj(c) ? str(c.name ?? c.full_name) : '')

/** A list row: the dashboard's normalised transaction plus the extra columns this screen shows. */
export function normalizeRow(raw) {
  const base = normalizeTransaction(raw)
  if (!base) return null
  return {
    ...base,
    feeKobo: koboOrNull(raw.fee_kobo),
    counterparty: nameOf(raw.counterparty) || str(raw.counterparty_name ?? raw.recipient_name ?? raw.sender_name),
    narration: str(raw.narration ?? raw.note ?? raw.description),
  }
}

export const normalizeRows = (data) => listFrom(data).map(normalizeRow).filter(Boolean)

/** Total matching rows when the backend says so (`count`), else null. */
export function totalCountOf(page) {
  const n = page && !Array.isArray(page) ? Number(page.count ?? page.total) : NaN
  return Number.isInteger(n) && n >= 0 ? n : null
}

/**
 * How an amount is shown: a sign AND a colour AND screen-reader text, so direction is never colour alone.
 * Only SUCCESSFUL rows are coloured and signed as money moved; pending, failed and reversed amounts stay neutral.
 * @returns {{ sign: '+'|'-'|'', tone: 'in'|'out'|'neutral', sr: string }}
 */
export function amountView(tx) {
  if (tx.status !== 'successful' || !tx.direction) {
    return { sign: '', tone: 'neutral', sr: tx.direction === 'in' ? 'Credit, ' : tx.direction === 'out' ? 'Debit, ' : '' }
  }
  return tx.direction === 'in' ? { sign: '+', tone: 'in', sr: 'Credit, ' } : { sign: '-', tone: 'out', sr: 'Debit, ' }
}

// ---------- detail ----------
/** Fee/tax lines: an array of { label, amount_kobo }. Entries without a usable amount are dropped, never guessed. */
function normalizeLines(list) {
  return (Array.isArray(list) ? list : [])
    .map((l, i) => {
      const o = obj(l)
      if (!o) return null
      const kobo = koboOrNull(o.amount_kobo ?? o.kobo ?? o.fee_kobo ?? o.amount)
      if (kobo === null) return null
      return { key: `${str(o.code ?? o.label ?? o.name)}-${i}`, label: str(o.label ?? o.name ?? o.description) || 'Fee', kobo }
    })
    .filter(Boolean)
}

const FEE_LIST_NAMES = ['fee_lines', 'fees', 'fee_breakdown']
const TAX_LIST_NAMES = ['tax_lines', 'vat_lines', 'taxes']

function feeLines(raw, feeKobo) {
  for (const n of FEE_LIST_NAMES) {
    const lines = normalizeLines(raw[n])
    if (lines.length) return lines
  }
  return feeKobo !== null && feeKobo > 0 ? [{ key: 'fee-0', label: 'Fee', kobo: feeKobo }] : []
}

function taxLines(raw) {
  for (const n of TAX_LIST_NAMES) {
    const lines = normalizeLines(raw[n])
    if (lines.length) return lines
  }
  const vat = koboOrNull(raw.vat_kobo ?? raw.tax_kobo)
  return vat !== null && vat > 0 ? [{ key: 'vat-0', label: 'VAT', kobo: vat }] : []
}

const timeOf = (v) => {
  const t = v ? new Date(v).getTime() : NaN
  return Number.isNaN(t) ? null : t
}

/**
 * Status timeline from the backend's TransactionEvent rows, oldest first. We never invent steps from the current
 * status: no events means no timeline.
 */
export function normalizeEvents(raw) {
  const list = Array.isArray(raw) ? raw : []
  const events = list
    .map((e, i) => {
      const o = obj(e)
      if (!o) return null
      const status = str(o.status ?? o.to_status ?? o.event ?? o.type).toLowerCase()
      if (!status) return null
      const at = o.created_at ?? o.timestamp ?? o.at ?? null
      return { key: str(o.id) || `${status}-${i}`, status, at, message: str(o.message ?? o.note ?? o.detail), order: i }
    })
    .filter(Boolean)
  return events.sort((a, b) => {
    const ta = timeOf(a.at)
    const tb = timeOf(b.at)
    return ta !== null && tb !== null && ta !== tb ? ta - tb : a.order - b.order
  })
}

function normalizeCounterparty(raw) {
  const c = obj(raw.counterparty)
  const accountNumber = str(c?.account_number ?? raw.account_number ?? raw.recipient_account)
  return {
    name: nameOf(raw.counterparty) || str(raw.counterparty_name ?? raw.recipient_name ?? raw.sender_name),
    bankName: str(c?.bank_name ?? raw.bank_name),
    accountNumberMasked: accountNumber ? maskAccount(accountNumber) : '',
    walletNumber: str(c?.wallet_number ?? raw.wallet_number),
  }
}

/** Full receipt shape for transactions/<reference>/. Returns null for anything that is not an object. */
export function normalizeDetail(raw) {
  const o = obj(raw)
  if (!o) return null
  const base = normalizeRow(o)
  if (!base) return null
  const reversal = obj(o.reversal)
  const feeKobo = koboOrNull(o.fee_kobo)
  return {
    ...base,
    feeKobo,
    totalKobo: koboOrNull(o.total_kobo ?? o.total_debit_kobo),
    feeLines: feeLines(o, feeKobo),
    taxLines: taxLines(o),
    party: normalizeCounterparty(o),
    providerReference: str(o.provider_reference ?? o.provider_ref),
    sessionId: str(o.session_id),
    token: str(o.provider_token ?? o.token ?? o.electricity_token),
    reversalReference: str(o.reversal_reference ?? reversal?.reference),
    failureReason: str(o.failure_reason ?? o.failure_message),
    completedAt: o.completed_at ?? null,
    events: normalizeEvents(o.events ?? o.timeline ?? o.status_history),
  }
}

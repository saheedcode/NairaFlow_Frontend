// Part 17 (Admin: platform earnings, commission history, commission settings).
//
// Section A (the API contract) was not available, so every backend field name below is a tolerant guess and every guess
// lives in THIS file (paths live in lib/api/endpoints.js). If the backend differs, change it here and list the deviation
// in the report. Components never read raw API fields.
//
// Money is integer kobo and is only DISPLAYED: the client never adds up, splits or recomputes earnings, fees or
// commission. Rates are integer basis points (500 bps = 5%) and are parsed/printed with string maths, never floats.
import { lagosDayKey, lastDayKeys, shortDayLabel } from '../../lib/dates.js'
import { TX_STATUSES } from '../../lib/statuses.js'
import { koboOrNull, listFrom } from '../dashboard/adapters.js'
import { SEARCH_MAX, apiParamsFromFilters, isDayKey } from '../transactions/adapters.js'

export { listFrom, hasMoreOf } from '../dashboard/adapters.js'
export { nextCursorOf } from '../funding/adapters.js'
export { SEARCH_MAX, activePresetId, datePresets, isDayKey } from '../transactions/adapters.js'

const str = (v) => (v === null || v === undefined ? '' : String(v))
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null)
const nameOf = (v) => (typeof v === 'string' ? v : obj(v) ? str(v.name ?? v.full_name ?? v.email) : '')

export const ADMIN_PAGE_SIZE = 20

/** A 403 from any admin endpoint means "this account may not see this", which is not a retryable error. */
export const isForbidden = (error) => error?.status === 403

/** The shared "not available on this server" answer for optional parts (chart, history). */
export const isMissingEndpoint = (error) => error?.status === 404 || error?.status === 501

const firstKobo = (o, names) => {
  for (const n of names) {
    const k = koboOrNull(o?.[n])
    if (k !== null) return k
  }
  return null
}

// ---------- basis points <-> percent (string maths only) ----------
/** 500 -> "5%", 750 -> "7.5%", 25 -> "0.25%". Anything that is not a non-negative integer -> "—". */
export function formatBps(bps) {
  const n = typeof bps === 'string' && /^\d+$/.test(bps.trim()) ? Number(bps) : bps
  if (!Number.isSafeInteger(n) || n < 0) return '—'
  const whole = Math.floor(n / 100)
  const frac = String(n % 100).padStart(2, '0').replace(/0+$/, '')
  return `${whole}${frac ? `.${frac}` : ''}%`
}

/** Text for the rate input from bps: 750 -> "7.5", 500 -> "5". */
export const bpsToPercentText = (bps) => formatBps(bps).replace(/%$/, '')

export const RATE_ERRORS = {
  empty: 'Enter the new rate as a percentage, for example 5 or 7.5.',
  invalid: 'Enter a valid percentage, for example 5 or 7.5.',
  too_many_decimals: 'Use at most 2 decimal places (0.01% is the smallest step).',
  too_small: 'That is below the minimum allowed rate.',
  too_large: 'That is above the maximum allowed rate.',
}

/**
 * "7.5" / "7.5%" / "0.25" -> integer basis points. Pure string maths: 0.1 + 0.2 style float errors cannot happen.
 * @param {string} input
 * @param {{ min?: number, max?: number }} [limits] in bps
 * @returns {{ bps: number|null, error: null|keyof typeof RATE_ERRORS }}
 */
export function parsePercentToBps(input, { min = 0, max = 10000 } = {}) {
  const fail = (error) => ({ bps: null, error })
  if (typeof input !== 'string') return fail('empty')
  const s = input.trim().replace(/%$/, '').trim()
  if (s === '') return fail('empty')
  if (!/^\d{1,3}(\.\d*)?$/.test(s) && !/^\.\d+$/.test(s)) return fail('invalid')
  const [whole = '', frac = ''] = s.split('.')
  if (frac.length > 2) return fail('too_many_decimals')
  const bps = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0') || '0')
  if (bps < min) return fail('too_small')
  if (bps > max) return fail('too_large')
  return { bps, error: null }
}

// ---------- earnings summary ----------
/** admin/earnings/ -> the five values sent by the contract. Missing values are never inferred. */
export function normalizeSummary(raw) {
  const o = obj(raw)
  if (!o) return null
  const nested = obj(o.summary) ? o.summary : obj(o.earnings) ? o.earnings : o
  return {
    settledKobo: koboOrNull(nested.settled_kobo),
    availableKobo: koboOrNull(nested.available_kobo),
    pendingKobo: koboOrNull(nested.pending_kobo),
    withdrawnKobo: koboOrNull(nested.withdrawn_kobo),
    inFlightKobo: koboOrNull(nested.in_flight_kobo),
  }
}

// ---------- earnings chart ----------
export const GRANULARITIES = [
  { id: 'daily', label: 'Daily (30 days)' },
  { id: 'monthly', label: 'Monthly (12 months)' },
]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monthLabel = (key) => {
  const [y, m] = key.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

/** Lagos-calendar range for the chart request. Monthly = from the 1st of the month 11 months back. */
export function seriesParams(granularity, now = new Date()) {
  const to = lagosDayKey(now)
  if (granularity === 'monthly') {
    const [y, m] = to.split('-').map(Number)
    const start = new Date(Date.UTC(y, m - 1 - 11, 1))
    return { granularity, from: start.toISOString().slice(0, 10), to }
  }
  return { granularity: 'daily', from: lastDayKeys(30, now)[0], to }
}

/** -> [{ key, label, kobo }] oldest first. Points without a usable amount or a recognisable date are dropped. */
export function normalizeSeries(data, granularity) {
  const monthly = granularity === 'monthly'
  const points = listFrom(data?.series ?? data)
    .map((p) => {
      const o = obj(p)
      if (!o) return null
      const when = str(o.date ?? o.day ?? o.month ?? o.period)
      const kobo = firstKobo(o, ['amount_kobo', 'commission_kobo', 'total_kobo', 'kobo'])
      if (kobo === null || !/^\d{4}-\d{2}(-\d{2})?/.test(when)) return null
      const key = monthly ? when.slice(0, 7) : when.slice(0, 10)
      if (!monthly && !isDayKey(key)) return null
      return { key, label: monthly ? monthLabel(key) : shortDayLabel(key), kobo }
    })
    .filter(Boolean)
  // One bar per period: a repeated period is malformed data, so the first one wins (amounts are never merged client-side).
  const seen = new Set()
  return points.filter((p) => (seen.has(p.key) ? false : seen.add(p.key))).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

// ---------- commission history: filters <-> URL <-> API ----------
export const SETTLEMENT_OPTIONS = [
  { value: '', label: 'All settlement' },
  { value: 'pending', label: 'Pending settlement' },
  { value: 'settled', label: 'Settled' },
]
export const COMMISSION_STATUS_OPTIONS = [{ value: '', label: 'All statuses' }, ...TX_STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) }))]

export const EMPTY_COMMISSION_FILTERS = Object.freeze({ from: '', to: '', status: '', settlement: '', reference: '', sender: '', recipient: '' })
const TEXT_KEYS = ['reference', 'sender', 'recipient']

/** URLSearchParams -> sanitised filters. The URL is user-editable, so anything unknown or malformed is ignored. */
export function commissionFiltersFromParams(sp) {
  let from = sp.get('from') || ''
  let to = sp.get('to') || ''
  if (!isDayKey(from)) from = ''
  if (!isDayKey(to)) to = ''
  if (from && to && from > to) [from, to] = [to, from]
  const status = sp.get('status') || ''
  const settlement = sp.get('settlement') || ''
  const out = {
    from,
    to,
    status: TX_STATUSES.includes(status) ? status : '',
    settlement: SETTLEMENT_OPTIONS.some((o) => o.value && o.value === settlement) ? settlement : '',
  }
  for (const k of TEXT_KEYS) out[k] = (sp.get(k) || '').trim().slice(0, SEARCH_MAX)
  return out
}

/** Write filters into a copy of `base`, leaving unrelated params alone. Empty values are removed. */
export function commissionParamsWithFilters(base, filters) {
  const next = new URLSearchParams(base)
  for (const k of Object.keys(EMPTY_COMMISSION_FILTERS)) {
    const v = typeof filters[k] === 'string' ? filters[k].trim() : ''
    if (v) next.set(k, v)
    else next.delete(k)
  }
  return next
}

export const hasActiveCommissionFilters = (f) => Object.keys(EMPTY_COMMISSION_FILTERS).some((k) => Boolean(f[k]))

/** Filters -> API query. Dates become explicit Lagos-time bounds so "today" means Lagos today. */
export function commissionApiParams(f) {
  const { from, to } = apiParamsFromFilters({ type: '', status: '', from: f.from, to: f.to, search: '' })
  return { from, to, status: f.status, settlement: f.settlement, reference: f.reference, sender: f.sender, recipient: f.recipient }
}

// ---------- commission rows ----------
export function normalizeCommission(raw) {
  const o = obj(raw)
  if (!o) return null
  const reference = str(o.reference ?? o.transaction_reference ?? obj(o.transaction)?.reference)
  const id = str(o.id)
  const key = id || reference
  if (!key) return null
  const bps = o.rate_bps ?? o.commission_rate_bps ?? o.rate_basis_points
  return {
    key,
    reference,
    sender: nameOf(o.sender) || str(o.sender_name),
    recipient: nameOf(o.recipient) || str(o.recipient_name),
    transferKobo: firstKobo(o, ['transfer_amount_kobo', 'amount_kobo']),
    rateBps: Number.isSafeInteger(Number(bps)) && bps !== null && bps !== '' && bps !== undefined ? Number(bps) : null,
    commissionKobo: firstKobo(o, ['commission_kobo', 'fee_kobo']),
    totalDebitKobo: firstKobo(o, ['total_debit_kobo', 'total_kobo']),
    status: str(o.status ?? o.transaction_status).toLowerCase(),
    settlement: str(o.settlement_status ?? o.settlement).toLowerCase(),
    createdAt: o.created_at ?? null,
    settledAt: o.settled_at ?? null,
  }
}
export const normalizeCommissions = (data) => listFrom(data).map(normalizeCommission).filter(Boolean)

/** Total matching rows when the backend says so (`count`), else null. */
export function totalCountOf(page) {
  const n = page && !Array.isArray(page) ? Number(page.count ?? page.total) : NaN
  return Number.isInteger(n) && n >= 0 ? n : null
}

// ---------- commission rate (a rule in admin/rules/) ----------
/** The rule that holds the platform commission rate, in basis points. Assumed key; the first fallback is any `*commission*bps*` rule. */
export const COMMISSION_RULE_KEY = 'commission_rate_bps'

const rateNumber = (v) => {
  const raw = obj(v) ? (v.bps ?? v.value ?? v.commission_rate_bps) : v
  const n = typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw) : raw
  return Number.isSafeInteger(n) && n >= 0 ? n : null
}

const flattenRules = (data) => listFrom(data).flatMap((r) => (obj(r) && Array.isArray(r.rules) ? r.rules : [r]))

/** Find the commission-rate rule in the rule list and read its value and allowed range. Null when it is not there. */
export function normalizeRateRule(data) {
  const rules = flattenRules(data).filter(obj)
  const rule = rules.find((r) => r.key === COMMISSION_RULE_KEY) || rules.find((r) => /commission/.test(str(r.key)) && /bps/.test(str(r.key)))
  if (!rule) return null
  const limits = obj(rule.constraints) || obj(rule.limits) || rule
  const min = rateNumber(limits.min ?? limits.min_value ?? limits.minimum)
  const max = rateNumber(limits.max ?? limits.max_value ?? limits.maximum)
  return {
    key: str(rule.key),
    bps: rateNumber(rule.value ?? rule.current_value),
    minBps: min,
    maxBps: max,
    updatedAt: rule.updated_at ?? null,
    updatedBy: nameOf(rule.updated_by),
    reason: str(rule.last_reason ?? rule.reason),
  }
}

/** Allowed range for the editor: the rule's own limits when it publishes them, else 0%-100% as a sanity bound only. */
export const rateLimits = (rule) => ({ min: rule?.minBps ?? 0, max: rule?.maxBps ?? 10000 })

/** Read a bps value out of whatever the audit log stores for "before"/"after" (a number, or { value }, or { key: value }). */
function bpsFromAudit(v) {
  const direct = rateNumber(v)
  if (direct !== null) return direct
  const o = obj(v)
  if (!o) return null
  return rateNumber(o[COMMISSION_RULE_KEY] ?? o.value ?? o.bps)
}

/** Previous rate changes from admin/audit-logs/ (or a `history` list on the rule). Shown as text only. */
export function normalizeRateHistory(data) {
  return listFrom(data?.history ?? data)
    .map((e, i) => {
      const o = obj(e)
      if (!o) return null
      return {
        key: str(o.id) || `change-${i}`,
        at: o.created_at ?? o.timestamp ?? null,
        actor: nameOf(o.actor) || str(o.actor_email ?? o.changed_by),
        reason: str(o.reason ?? obj(o.metadata)?.reason ?? obj(o.extra)?.reason),
        fromBps: bpsFromAudit(o.before ?? o.old_value ?? o.from_value ?? o.previous),
        toBps: bpsFromAudit(o.after ?? o.new_value ?? o.to_value ?? o.value),
      }
    })
    .filter(Boolean)
}

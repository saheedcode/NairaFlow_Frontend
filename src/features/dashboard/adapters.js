// Turns API payloads into the small shapes the Dashboard renders.
//
// Wallet fields follow the contract (docs/FRONTEND-API-ROUTES.md). KYC and transaction readers below are still tolerant
// until Parts 16-17 rebuild them. Components never read raw API fields: change the contract mapping HERE. Money is integer kobo throughout and is never computed as authority:
// the only arithmetic is summing the amounts of already-successful transactions for the 30-day overview.
import { ArrowDownToLine, FileText, Landmark, Send, Smartphone } from 'lucide-react'
import { lagosDayKey, lastDayKeys, shortDayLabel } from '../../lib/dates.js'

/** number | digit-string -> safe integer kobo, else null (so bad data renders as "—", never as a wrong amount). */
export function koboOrNull(v) {
  if (typeof v === 'number') return Number.isSafeInteger(v) ? v : null
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) {
    const n = Number(v.trim())
    return Number.isSafeInteger(n) ? n : null
  }
  return null
}

/** Lists come back as a bare array or as { results, ... }. */
export const listFrom = (data) => (Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : [])
/** Legacy helper still re-exported by pages that are removed or rebuilt in later parts. */
export const hasMoreOf = (data) => Boolean(data && !Array.isArray(data) && (data.next || data.next_cursor || data.has_more))

// ---------- limits ----------
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** Contract money object { kobo, naira } -> kobo, else null. */
export const moneyObjKobo = (v) => (isObj(v) ? koboOrNull(v.kobo) : null)

/** Reads `base` as { kobo, naira } or `base_kobo` as an integer. */
const readMoney = (src, base) => (isObj(src) ? (moneyObjKobo(src[base]) ?? koboOrNull(src[`${base}_kobo`])) : null)

/**
 * wallet.limits -> kobo values. `perTransactionKobo: null` is a real answer (no per-transaction limit), so
 * `perTransactionKnown` says whether the backend sent the key at all.
 */
function normalizeLimits(raw) {
  if (!isObj(raw)) return null
  return {
    dailyLimitKobo: readMoney(raw, 'daily_limit'),
    maxBalanceKobo: readMoney(raw, 'max_balance'),
    perTransactionKobo: readMoney(raw, 'per_transaction'),
    perTransactionKnown: 'per_transaction_kobo' in raw || 'per_transaction' in raw,
  }
}

// ---------- wallet ----------
// Contract: GET wallet/ -> { balance_kobo, balance_naira, currency, status, tier, daily_outflow_kobo, remaining_daily_limit_kobo, limits }.
// There is no wallet number and no is_mock field. `status` is the only authority on whether money actions are allowed.
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '')

export function normalizeWallet(raw) {
  if (!raw || typeof raw !== 'object') return null
  const status = text(raw.status).toLowerCase()
  // Fail closed on missing status as well as a non-active status; the backend remains authoritative on every write.
  const active = status === 'active'
  return {
    balanceKobo: koboOrNull(raw.balance_kobo),
    balanceNaira: text(raw.balance_naira),
    currency: text(raw.currency) || 'NGN',
    status,
    active,
    /** Kept for existing callers: true whenever money actions must be disabled (frozen, suspended, closed...). */
    frozen: !active,
    tier: raw.tier !== null && raw.tier !== undefined && Number.isFinite(Number(raw.tier)) ? Number(raw.tier) : null,
    dailyOutflowKobo: koboOrNull(raw.daily_outflow_kobo),
    remainingDailyKobo: koboOrNull(raw.remaining_daily_limit_kobo),
    limits: normalizeLimits(raw.limits),
  }
}

// ---------- KYC ----------
// Contract: GET kyc/status/ -> { tier, tier_name, status, verification, limits, daily_outflow, remaining_daily_limit, next_tier|null },
// money values are { kobo, naira }. The shapes of `limits`, `verification` and `next_tier` are not spelled out, so they are
// read defensively: only fields that are present and valid are kept, and anything else is ignored (never guessed).
/** Short display text from a string, or from { status | state | label | name } when the backend sends an object. */
function plainText(v) {
  if (typeof v === 'string') return v.trim()
  if (isObj(v)) return text(v.status) || text(v.state) || text(v.label) || text(v.name)
  return ''
}

/** next_tier: null = top tier. An object keeps only the fields present; an unknown shape keeps nothing but a flag. */
function normalizeNextTier(raw) {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number' || typeof raw === 'string') {
    const n = Number(raw)
    return Number.isFinite(n) && String(raw).trim() !== '' ? { tier: n, name: '', status: '', limits: null } : { tier: null, name: plainText(raw), status: '', limits: null }
  }
  if (!isObj(raw)) return { tier: null, name: '', status: '', limits: null }
  const n = Number(raw.tier)
  const limits = normalizeLimits(raw.limits) || normalizeLimits(raw)
  const hasLimit = limits && (limits.dailyLimitKobo !== null || limits.maxBalanceKobo !== null || limits.perTransactionKobo !== null)
  return {
    tier: raw.tier !== null && raw.tier !== undefined && Number.isFinite(n) ? n : null,
    name: text(raw.tier_name) || text(raw.name),
    status: plainText(raw.status),
    limits: hasLimit ? limits : null,
  }
}

/**
 * Tier, name, status, verification, today's usage, limits and the next tier. Limits and usage prefer wallet/ (documented integer
 * kobo) and fall back to kyc/status/ ({kobo, naira} objects) so each screen has one source of truth for its numbers.
 */
export function normalizeKyc(rawKyc, rawWallet) {
  if (!isObj(rawKyc)) return null
  const tierN = Number(rawKyc.tier)
  const tier = rawKyc.tier !== null && rawKyc.tier !== undefined && Number.isFinite(tierN) ? tierN : null
  const wl = normalizeLimits(rawWallet?.limits)
  const kl = normalizeLimits(rawKyc.limits)
  return {
    tier,
    tierName: text(rawKyc.tier_name),
    status: text(rawKyc.status),
    verification: plainText(rawKyc.verification),
    dailyRemainingKobo: koboOrNull(rawWallet?.remaining_daily_limit_kobo) ?? moneyObjKobo(rawKyc.remaining_daily_limit),
    dailyOutflowKobo: koboOrNull(rawWallet?.daily_outflow_kobo) ?? moneyObjKobo(rawKyc.daily_outflow),
    dailyLimitKobo: wl?.dailyLimitKobo ?? kl?.dailyLimitKobo ?? null,
    maxBalanceKobo: wl?.maxBalanceKobo ?? kl?.maxBalanceKobo ?? null,
    perTransactionKobo: wl?.perTransactionKnown ? wl.perTransactionKobo : (kl?.perTransactionKobo ?? null),
    perTransactionKnown: Boolean(wl?.perTransactionKnown || kl?.perTransactionKnown),
    nextTier: normalizeNextTier(rawKyc.next_tier),
  }
}

/** Display-only percentage (0-100, integer) of today's outflow against the daily limit. null when it cannot be worked out. */
export function usagePercent(outflowKobo, limitKobo) {
  if (!Number.isSafeInteger(outflowKobo) || !Number.isSafeInteger(limitKobo) || limitKobo <= 0 || outflowKobo < 0) return null
  const pct = (BigInt(outflowKobo) * 100n) / BigInt(limitKobo)
  return pct > 100n ? 100 : Number(pct)
}

// ---------- transactions ----------
// Contract row: { id, reference, type, direction: in|out, amount_kobo, amount_naira, balance_after_kobo, balance_after_naira,
// description, status: successful|reversed, created_at }. `type` values are not documented, so labels fall back to a readable
// version of whatever the backend sends. Direction is only ever 'in' or 'out'; anything else stays null (no sign shown).
const TYPE_LABELS = [
  [/fund|deposit/, 'Wallet funding'],
  [/bank|withdraw|payout/, 'Bank withdrawal'],
  [/transfer|p2p|send/, 'Wallet transfer'],
  [/airtime/, 'Airtime purchase'],
  [/data/, 'Data purchase'],
  [/electric/, 'Electricity bill'],
  [/cable|tv/, 'Cable TV'],
  [/bill/, 'Bill payment'],
  [/reversal|refund/, 'Reversal'],
]
const prettify = (s) => String(s || 'Transaction').replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
export const typeLabel = (type) => {
  const t = String(type || '').toLowerCase()
  return TYPE_LABELS.find(([re]) => re.test(t))?.[1] || prettify(type)
}

export function iconFor(tx) {
  const t = String(tx.type || '').toLowerCase()
  if (/airtime|data/.test(t)) return Smartphone
  if (/bill|electric|cable|tv/.test(t)) return FileText
  if (/bank|withdraw|payout/.test(t)) return Landmark
  if (tx.direction === 'in') return ArrowDownToLine
  return Send
}

export function normalizeTransaction(raw) {
  if (!raw || typeof raw !== 'object') return null
  const direction = raw.direction === 'in' || raw.direction === 'out' ? raw.direction : null
  const description = text(raw.description)
  return {
    key: String(raw.id ?? raw.reference ?? `${raw.created_at}-${raw.amount_kobo}`),
    id: raw.id !== null && raw.id !== undefined ? String(raw.id) : '',
    reference: raw.reference ? String(raw.reference) : '',
    type: raw.type ? String(raw.type) : '',
    status: raw.status ? String(raw.status) : '',
    direction,
    amountKobo: koboOrNull(raw.amount_kobo),
    balanceAfterKobo: koboOrNull(raw.balance_after_kobo),
    description,
    title: description || typeLabel(raw.type),
    createdAt: raw.created_at || null,
  }
}

export const normalizeTransactions = (data) => listFrom(data).map(normalizeTransaction).filter(Boolean)

/** True when the backend says there are more rows than the page we fetched (`next`, or `count` above the rows returned). */
export function hasMorePages(data) {
  if (!data || Array.isArray(data)) return false
  if (data.next) return true
  return Number.isSafeInteger(data.count) && data.count > listFrom(data).length
}

// ---------- 30-day overview (display only) ----------
/**
 * Sums SUCCESSFUL transactions per Lagos day. Pending/failed/reversed never count as money moved.
 * Totals are BigInt so they cannot lose precision; chart values are Numbers (geometry only).
 *
 * `partial` = the backend has more rows than we fetched. We then only chart the days the fetched rows actually span
 * (earliest to latest row), because a day outside that span is "unknown", not "zero". Nothing is extrapolated.
 * @returns {{ days: {key,label,tick,income,spent}[], totals: {inKobo: bigint, outKobo: bigint, count: number},
 *   hasData: boolean, hasChart: boolean, covered: {from: string, to: string}|null }}
 */
export function buildOverview(transactions, { days = 30, now = new Date(), partial = false } = {}) {
  let keys = lastDayKeys(days, now)
  const inWindow = new Set(keys)
  const rowDays = transactions.map((tx) => lagosDayKey(tx.createdAt)).filter((k) => k && inWindow.has(k)).sort()
  if (partial && rowDays.length > 0) {
    keys = keys.filter((k) => k >= rowDays[0] && k <= rowDays[rowDays.length - 1])
  }
  const index = new Map(keys.map((k, i) => [k, i]))
  const inB = keys.map(() => 0n)
  const outB = keys.map(() => 0n)
  let inTotal = 0n
  let outTotal = 0n
  let count = 0
  let moved = 0
  for (const tx of transactions) {
    const i = index.get(lagosDayKey(tx.createdAt))
    if (i === undefined) continue
    count += 1
    if (tx.status !== 'successful' || tx.amountKobo === null || tx.amountKobo < 0 || !tx.direction) continue
    const amt = BigInt(tx.amountKobo)
    if (tx.direction === 'in') { inB[i] += amt; inTotal += amt } else { outB[i] += amt; outTotal += amt }
    moved += 1
  }
  const n = keys.length
  return {
    days: keys.map((key, i) => ({
      key,
      label: shortDayLabel(key),
      tick: i === n - 1 || (i % 7 === 0 && n - 1 - i >= 4),
      income: Number(inB[i]),
      spent: Number(outB[i]),
    })),
    totals: { inKobo: inTotal, outKobo: outTotal, count },
    hasData: moved > 0,
    hasChart: moved > 0 && n >= 2, // the line chart needs two or more days
    covered: n > 0 ? { from: keys[0], to: keys[n - 1] } : null,
  }
}

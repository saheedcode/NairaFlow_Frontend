// Turns the transfer endpoints' payloads into the small shapes the Send Money screens render.
//
// Section A (the API contract) was not available when this was written, so field names are tolerant guesses.
// Every guess lives in this file (plus lib/api/endpoints.js for paths). If the backend differs, change it HERE and
// list the deviation in the report. Money is integer kobo. The client only DISPLAYS fees/totals/balances the
// backend returned; the single exception is "balance after", which is shown from the backend value when present and
// otherwise derived with integer maths for display only (never sent anywhere, never an authority).
import { koboOrNull, listFrom } from '../dashboard/adapters.js'
import { formatNaira } from '../../lib/money.js'

const str = (v) => (v === null || v === undefined ? '' : String(v))

// ---------- recipient ----------
/** Compact what the user typed. Emails are lower-cased; phone/wallet numbers lose spaces, dashes and brackets. */
export function normalizeIdentifier(input) {
  const s = str(input).trim()
  if (s.includes('@')) return s.toLowerCase()
  return s.replace(/[\s\-().]/g, '')
}

/** Cheap shape check so we do not call the resolver on every keystroke. The backend is the real validator. */
export function looksResolvable(input) {
  const s = normalizeIdentifier(input)
  if (!s) return false
  if (s.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)
  return /^\+?\d{10,14}$/.test(s)
}

export function initialsOf(name) {
  const parts = str(name).replace(/[^\p{L}\s'-]/gu, ' ').split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/** The resolved recipient. `name` is already masked by the backend; we never try to unmask it. */
export function normalizeRecipient(raw, identifier) {
  if (!raw || typeof raw !== 'object') return null
  const name = str(raw.masked_name ?? raw.display_name ?? raw.full_name ?? raw.name)
  if (!name) return null
  return {
    name,
    initials: initialsOf(name),
    identifier: str(raw.wallet_number ?? raw.identifier) || identifier,
    walletNumber: str(raw.wallet_number),
  }
}

// ---------- quote ----------
/** 500 bps -> "5", 125 -> "1.25", 50 -> "0.5" (string only, integer maths). */
export function bpsToPercent(bps) {
  const n = Number(bps)
  if (!Number.isInteger(n) || n < 0) return ''
  const whole = Math.floor(n / 100)
  const frac = String(n % 100).padStart(2, '0').replace(/0$/, '')
  return n % 100 ? `${whole}.${frac}` : String(whole)
}

export function normalizeQuote(raw) {
  if (!raw || typeof raw !== 'object') return null
  const amountKobo = koboOrNull(raw.amount_kobo)
  const feeKobo = koboOrNull(raw.fee_kobo)
  const totalKobo = koboOrNull(raw.total_kobo ?? raw.total_debit_kobo)
  if (amountKobo === null || feeKobo === null || totalKobo === null) return null // never show a half-known fee
  const bps = raw.fee_rate_bps ?? raw.rate_bps ?? raw.commission_rate_bps
  const percent = bps !== undefined && bps !== null ? bpsToPercent(bps) : str(raw.fee_percent ?? raw.rate_percent)
  const expiresMs = raw.expires_at ? Date.parse(raw.expires_at) : NaN
  return {
    quoteId: str(raw.quote_id ?? raw.id),
    amountKobo,
    feeKobo,
    totalKobo,
    ratePercent: percent,
    balanceAfterKobo: koboOrNull(raw.balance_after_kobo),
    expiresAtMs: Number.isNaN(expiresMs) ? null : expiresMs,
  }
}

/** Display-only: balance minus total, with integer maths. null when either is unknown. */
export function balanceAfter(balanceKobo, totalKobo) {
  if (balanceKobo === null || balanceKobo === undefined || totalKobo === null || totalKobo === undefined) return null
  return Number(BigInt(balanceKobo) - BigInt(totalKobo))
}

/** True when the quote's total is more than the wallet holds (so Confirm is disabled). Unknown balance blocks too. */
export const exceedsBalance = (balanceKobo, totalKobo) => balanceKobo === null || balanceKobo === undefined || BigInt(totalKobo) > BigInt(balanceKobo)

export const secondsLeft = (expiresAtMs, now = Date.now()) => (expiresAtMs === null ? null : Math.max(0, Math.ceil((expiresAtMs - now) / 1000)))

// ---------- transfer result ----------
/** Merge the create-transfer response with the polled transaction (polled wins). Status is ONLY ever the backend's. */
export function normalizeTransfer(...sources) {
  const raws = sources.filter((s) => s && typeof s === 'object')
  if (!raws.length) return null
  const pick = (...names) => {
    for (const r of [...raws].reverse()) for (const n of names) if (r[n] !== undefined && r[n] !== null && r[n] !== '') return r[n]
    return undefined
  }
  const counterparty = pick('counterparty')
  return {
    reference: str(pick('reference', 'transaction_reference')),
    status: str(pick('status')),
    amountKobo: koboOrNull(pick('amount_kobo')),
    feeKobo: koboOrNull(pick('fee_kobo')),
    totalKobo: koboOrNull(pick('total_kobo', 'total_debit_kobo')),
    recipientName: str(pick('recipient_name') || (counterparty && typeof counterparty === 'object' ? counterparty.name : counterparty)),
    note: str(pick('note', 'narration', 'description')),
    createdAt: pick('created_at', 'timestamp') ?? null,
    failureReason: str(pick('failure_reason', 'failure_message', 'reason', 'message')),
  }
}

// ---------- recents (derived from real transfer history) ----------
const isWalletTransfer = (raw) => {
  const t = str(raw.type).toLowerCase()
  const dir = str(raw.direction ?? raw.entry_type).toLowerCase()
  return /transfer|p2p|send/.test(t) && !/bank/.test(t) && !/^(in|credit|credited|inflow|incoming|received)$/.test(dir)
}

/**
 * Distinct people the user has sent money to, newest first. A row only qualifies when the backend gave us something
 * we can resolve again (wallet number, phone or email) and a name; otherwise we skip it rather than guess.
 */
export function recentRecipientsFrom(data, max = 5) {
  const seen = new Set()
  const out = []
  for (const raw of listFrom(data)) {
    if (!raw || typeof raw !== 'object' || !isWalletTransfer(raw)) continue
    const c = raw.counterparty && typeof raw.counterparty === 'object' ? raw.counterparty : {}
    const identifier = str(c.wallet_number ?? c.identifier ?? c.phone ?? c.email ?? raw.counterparty_wallet_number)
    const name = str(c.name ?? c.full_name ?? raw.counterparty_name ?? raw.recipient_name)
    if (!identifier || !name || seen.has(identifier)) continue
    seen.add(identifier)
    out.push({ identifier, name, initials: initialsOf(name), lastAmountKobo: koboOrNull(raw.amount_kobo), createdAt: raw.created_at ?? null, status: str(raw.status) })
    if (out.length >= max) break
  }
  return out
}

export const NOTE_MAX = 60
/** Notes are plain text: drop control characters and collapse whitespace. React escapes the rest on render. */
// eslint-disable-next-line no-control-regex
export const cleanNote = (s) => str(s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX)

/** Error codes that should offer an upgrade or funding shortcut next to the message. */
export function errorAction(error) {
  const c = error?.code
  if (c === 'insufficient_funds') return { to: '/dashboard/virtual', label: 'Fund wallet' }
  if (c === 'daily_limit_exceeded' || c === 'per_transaction_limit_exceeded' || c === 'max_balance_exceeded') return { to: '/dashboard/kyc', label: 'Upgrade your tier' }
  return null
}

/** Amount problems we can see before asking for a quote. Advice only: the backend still enforces everything. */
export function amountIssue(kobo, wallet, kyc) {
  if (kobo === null) return null
  if (wallet?.balanceKobo != null && kobo > wallet.balanceKobo) {
    return { code: 'insufficient_funds', text: `You need ${formatNaira(kobo - wallet.balanceKobo)} more in your wallet.` }
  }
  if (kyc?.perTransactionKobo != null && kobo > kyc.perTransactionKobo) {
    return { code: 'per_transaction_limit_exceeded', text: `Your tier allows up to ${formatNaira(kyc.perTransactionKobo)} per transfer.` }
  }
  if (kyc?.dailyRemainingKobo != null && kobo > kyc.dailyRemainingKobo) {
    return { code: 'daily_limit_exceeded', text: `You can still send up to ${formatNaira(kyc.dailyRemainingKobo)} today.` }
  }
  return null
}

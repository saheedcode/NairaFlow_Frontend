// Turns the bank-transfer endpoints' payloads into the small shapes the bank screens render.
//
// Section A (the API contract) was not available when this was written, so field names are tolerant guesses.
// Every guess lives in this file (plus lib/api/endpoints.js for paths). If the backend differs, change it HERE and list
// the deviation in the report. Money is integer kobo and the client only DISPLAYS the fees/totals the backend returned.
import { koboOrNull, listFrom } from '../dashboard/adapters.js'
import { initialsOf, secondsLeft } from '../send/adapters.js'

const str = (v) => (v === null || v === undefined ? '' : String(v))

export const ACCOUNT_LENGTH = 10
/** NUBAN: exactly 10 digits. The backend/provider is the real validator. */
export const isAccountNumber = (s) => new RegExp(`^\\d{${ACCOUNT_LENGTH}}$`).test(str(s))
export const digitsOnly = (s) => str(s).replace(/\D/g, '').slice(0, ACCOUNT_LENGTH)
/** "0123456789" -> "••••••6789". Never show a full account number back on receipts. */
export const maskAccount = (s) => {
  const d = str(s).replace(/\s/g, '')
  return d.length <= 4 ? d : `${'•'.repeat(Math.max(d.length - 4, 0))}${d.slice(-4)}`
}

// ---------- banks ----------
export function normalizeBanks(data) {
  const seen = new Set()
  const out = []
  for (const raw of listFrom(data)) {
    if (!raw || typeof raw !== 'object') continue
    const code = str(raw.code ?? raw.bank_code ?? raw.slug)
    const name = str(raw.name ?? raw.bank_name).trim()
    if (!code || !name || seen.has(code)) continue
    seen.add(code)
    out.push({ code, name })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** Case-insensitive "contains" filter; empty query returns everything. */
export const filterBanks = (banks, query) => {
  const q = str(query).trim().toLowerCase()
  return q ? banks.filter((b) => b.name.toLowerCase().includes(q)) : banks
}

const RECENT_KEY = 'nf.recentBanks'
const RECENT_MAX = 3
/** Recently used bank CODES only (no account data), kept per device as a convenience. */
export function readRecentBankCodes(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(RECENT_KEY) || '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}
export function rememberBankCode(code, storage = globalThis.localStorage) {
  try {
    const next = [code, ...readRecentBankCodes(storage).filter((c) => c !== code)].slice(0, RECENT_MAX)
    storage?.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    /* storage can be blocked: it is only a convenience */
  }
}

// ---------- account name resolve ----------
export function normalizeResolvedAccount(raw, { bankCode = '', accountNumber = '' } = {}) {
  if (!raw || typeof raw !== 'object') return null
  const accountName = str(raw.account_name ?? raw.name ?? raw.full_name).trim()
  if (!accountName) return null // answered, but with nothing to confirm: never proceed on a blank name
  return {
    accountName,
    initials: initialsOf(accountName),
    accountNumber: str(raw.account_number) || accountNumber,
    bankCode: str(raw.bank_code) || bankCode,
    bankName: str(raw.bank_name),
  }
}

// ---------- route health ----------
/** -> { level: 'ok' | 'degraded' | 'unavailable', message }. Unknown/absent data is 'ok' (never block on a guess). */
export function normalizeHealth(raw) {
  if (!raw || typeof raw !== 'object') return { level: 'ok', message: '' }
  const s = str(raw.status ?? raw.state ?? raw.health).toLowerCase()
  const message = str(raw.message ?? raw.detail)
  if (raw.available === false || /^(unavailable|down|outage|offline|closed)$/.test(s) || raw.circuit_open === true) return { level: 'unavailable', message }
  if (raw.degraded === true || /^(degraded|slow|partial|half_open|half-open|warning)$/.test(s)) return { level: 'degraded', message }
  return { level: 'ok', message }
}

// ---------- quote ----------
const LINE_FIELDS = [
  ['platform_fee_kobo', 'Platform fee'],
  ['service_fee_kobo', 'Platform fee'],
  ['provider_fee_kobo', 'Transfer fee'],
  ['transfer_fee_kobo', 'Transfer fee'],
  ['nip_fee_kobo', 'Transfer fee'],
  ['vat_kobo', 'VAT'],
  ['vat_on_fee_kobo', 'VAT'],
]
/** Fee lines exactly as the backend itemised them (array form first, then the flat *_kobo fields). Zero lines are kept. */
export function feeLinesFrom(raw) {
  const arr = raw?.fee_lines ?? raw?.fees ?? raw?.fee_breakdown
  if (Array.isArray(arr)) {
    return arr
      .map((l) => ({ label: str(l?.label ?? l?.name ?? l?.type ?? 'Fee'), kobo: koboOrNull(l?.amount_kobo ?? l?.kobo) }))
      .filter((l) => l.kobo !== null)
  }
  const out = []
  const used = new Set()
  for (const [field, label] of LINE_FIELDS) {
    const kobo = koboOrNull(raw?.[field])
    if (kobo === null || used.has(label)) continue
    used.add(label)
    out.push({ label, kobo })
  }
  return out
}

export function normalizeBankQuote(raw) {
  if (!raw || typeof raw !== 'object') return null
  const amountKobo = koboOrNull(raw.amount_kobo)
  const totalKobo = koboOrNull(raw.total_kobo ?? raw.total_debit_kobo)
  const feeKobo = koboOrNull(raw.fee_kobo ?? raw.total_fee_kobo)
  const lines = feeLinesFrom(raw)
  if (amountKobo === null || totalKobo === null || (feeKobo === null && lines.length === 0)) return null // never show a half-known fee
  const expiresMs = raw.expires_at ? Date.parse(raw.expires_at) : NaN
  return {
    quoteId: str(raw.quote_id ?? raw.id),
    amountKobo,
    feeKobo,
    lines,
    totalKobo,
    balanceAfterKobo: koboOrNull(raw.balance_after_kobo),
    expiresAtMs: Number.isNaN(expiresMs) ? null : expiresMs,
  }
}
export { secondsLeft }

// ---------- transfer result ----------
/** Merge the create response with the polled transaction (polled wins), plus what the user chose as fallback. */
export function normalizeBankTransfer(fallback, ...sources) {
  const raws = sources.filter((s) => s && typeof s === 'object')
  if (!raws.length) return null
  const cp = (r) => (r.counterparty && typeof r.counterparty === 'object' ? r.counterparty : {})
  const pick = (...names) => {
    for (const r of [...raws].reverse()) {
      for (const n of names) {
        if (r[n] !== undefined && r[n] !== null && r[n] !== '') return r[n]
        if (cp(r)[n] !== undefined && cp(r)[n] !== null && cp(r)[n] !== '') return cp(r)[n]
      }
    }
    return undefined
  }
  const status = str(pick('status'))
  const lines = [...raws].reverse().map(feeLinesFrom).find((l) => l.length) || []
  return {
    reference: str(pick('reference', 'transaction_reference')),
    status,
    amountKobo: koboOrNull(pick('amount_kobo')),
    feeKobo: koboOrNull(pick('fee_kobo', 'total_fee_kobo')),
    lines,
    totalKobo: koboOrNull(pick('total_kobo', 'total_debit_kobo')),
    bankName: str(pick('bank_name')) || fallback?.bankName || '',
    accountName: str(pick('account_name', 'recipient_name', 'name')) || fallback?.accountName || '',
    accountNumber: str(pick('account_number')) || fallback?.accountNumber || '',
    sessionId: str(pick('session_id', 'nibss_session_id', 'provider_reference')),
    narration: str(pick('narration', 'note', 'description')) || fallback?.narration || '',
    createdAt: pick('created_at', 'timestamp') ?? null,
    failureReason: str(pick('failure_reason', 'failure_message', 'reason', 'message')),
    // "Refunded" is only claimed when the backend says so.
    refunded: status === 'reversed' || pick('refunded') === true || Boolean(pick('reversal_reference')),
  }
}

// ---------- lifecycle ----------
export const LIFECYCLE = [
  { key: 'initiated', label: 'Initiated' },
  { key: 'pending_authorization', label: 'Pending authorization' },
  { key: 'processing', label: 'Processing' },
]
/** For the stepper: which steps are done / current, and what the final step is. Pure display of the backend status. */
export function lifecycleView(status) {
  const order = ['initiated', 'pending_authorization', 'processing']
  const idx = order.indexOf(status)
  const terminal = status === 'successful' ? 'success' : status === 'failed' || status === 'reversed' ? 'failed' : null
  const steps = LIFECYCLE.map((s, i) => ({ ...s, state: terminal ? 'done' : i < idx ? 'done' : i === idx ? 'current' : 'todo' }))
  return { steps, terminal }
}

// ---------- beneficiaries ----------
export function normalizeBeneficiaries(data) {
  return listFrom(data)
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return null
      const accountNumber = str(raw.account_number)
      const bankCode = str(raw.bank_code)
      const accountName = str(raw.account_name ?? raw.name)
      if (!raw.id || !isAccountNumber(accountNumber) || !bankCode || !accountName) return null
      return { id: String(raw.id), bankCode, bankName: str(raw.bank_name), accountNumber, accountName, initials: initialsOf(accountName) }
    })
    .filter(Boolean)
}

/** Backend has no beneficiaries feature (404/501/not_implemented): hide the UI instead of showing an error. */
export const beneficiariesUnsupported = (err) => Boolean(err) && (err.status === 404 || err.status === 501 || err.code === 'not_implemented')

// "Report a problem" (Part 15) lives in features/disputes/adapters.js: import reportProblemPath from there.

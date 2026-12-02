// Turns wallet/funding-account/ and wallet/funding/ payloads into the small shapes the Fund Wallet page renders.
//
// Section A (the API contract) was not available when this was written, so field names are tolerant guesses.
// Every guess lives in this file. If the backend differs, change it HERE and list it in the report; components
// never read raw API fields. Money is integer kobo and is only ever displayed, never computed.
import { koboOrNull, listFrom } from '../dashboard/adapters.js'

export { listFrom, hasMoreOf } from '../dashboard/adapters.js'

const str = (v) => (v === null || v === undefined ? '' : String(v))

/** @typedef {'active'|'pending'|'unavailable'} AccountState */

function normalizeAccount(raw, i = 0) {
  if (!raw || typeof raw !== 'object') return null
  const number = str(raw.account_number ?? raw.number).replace(/\s+/g, '')
  if (!number) return null
  return {
    id: str(raw.id ?? raw.reference ?? number) || `acct-${i}`,
    label: str(raw.label ?? raw.name ?? raw.account_label),
    number,
    bankName: str(raw.bank_name ?? raw.bank),
    accountName: str(raw.account_name ?? raw.name_on_account),
  }
}

/**
 * Accepts a single account object, `{ status, accounts: [...] }` (merchant), or a bare array.
 * State rules: backend `status` wins; an "active" status without a usable account number is treated as unavailable,
 * so the UI never shows an empty copy box.
 */
export function normalizeFundingAccount(raw) {
  if (!raw || typeof raw !== 'object') return null
  const list = Array.isArray(raw) ? raw : Array.isArray(raw.accounts) ? raw.accounts : null
  const accounts = (list ?? [raw]).map(normalizeAccount).filter(Boolean)
  const declared = Array.isArray(raw) ? '' : str(raw.status).toLowerCase()
  /** @type {AccountState} */
  let state
  if (declared === 'pending' || declared === 'unavailable') state = declared
  else if (accounts.length > 0) state = 'active'
  else state = declared === 'active' ? 'unavailable' : 'pending'
  return {
    state,
    accounts,
    primary: accounts[0] || null,
    reason: str(raw.reason ?? raw.message ?? raw.detail),
    canCreate: !Array.isArray(raw) && (raw.can_create === true || raw.can_create_accounts === true),
  }
}

// ---------- funding history ----------
/** Funding rows are pending | successful | failed. Anything else the backend sends is shown as pending, never as success. */
export function fundingStatus(s) {
  const v = str(s).toLowerCase()
  if (v === 'successful' || v === 'success' || v === 'completed') return 'successful'
  if (v === 'failed' || v === 'reversed') return 'failed'
  return 'pending'
}

export function normalizeFundingItem(raw) {
  if (!raw || typeof raw !== 'object') return null
  const reference = str(raw.reference ?? raw.id)
  const providerReference = str(raw.provider_reference ?? raw.provider_ref)
  return {
    key: reference || providerReference || `${raw.created_at}-${raw.amount_kobo}`,
    reference,
    providerReference,
    transactionReference: str(raw.transaction_reference ?? raw.transaction ?? reference),
    amountKobo: koboOrNull(raw.amount_kobo),
    status: fundingStatus(raw.status),
    createdAt: raw.created_at ?? raw.timestamp ?? null,
  }
}

export const normalizeFundingPage = (data) => listFrom(data).map(normalizeFundingItem).filter(Boolean)

/** Cursor for the next page: `next_cursor`, else the `cursor` param of a `next` URL, else a bare `next` token. */
export function nextCursorOf(page) {
  if (!page || Array.isArray(page)) return undefined
  if (page.next_cursor) return String(page.next_cursor)
  if (page.next) {
    const next = String(page.next)
    try {
      const c = new URL(next, 'http://x').searchParams.get('cursor')
      if (c) return c
    } catch {
      /* not a URL: fall through */
    }
    if (!/[/?]/.test(next)) return next
  }
  return undefined
}

export const FUNDING_FILTERS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'successful', label: 'Successful' },
  { value: 'failed', label: 'Failed' },
]

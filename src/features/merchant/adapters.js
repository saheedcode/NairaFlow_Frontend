// Part 3 (merchant dashboard and store management).
//
// Section A (the API contract) was not available, so every backend field name below is a tolerant guess and every
// guess lives in THIS file (paths live in lib/api/endpoints.js). If the backend differs, change it here and list the
// deviation in the report. Components never read raw API fields.
//
// Money is integer kobo and is only DISPLAYED: the client never adds up or recomputes today's total, balances or
// settlement. A figure the backend did not send is null and renders as a dash, never as a made-up zero.
import { normalizeNgPhone } from '../../lib/phone.js'
import { koboOrNull, listFrom } from '../dashboard/adapters.js'

export { listFrom, hasMoreOf } from '../dashboard/adapters.js'
export { nextCursorOf } from '../funding/adapters.js'

const str = (v) => (v === null || v === undefined ? '' : String(v))
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null)

/** The shared "not available on this server" answer for optional parts. */
export const isMissingEndpoint = (error) => error?.status === 404 || error?.status === 501
export const isForbidden = (error) => error?.status === 403

export const INCOMING_LIMIT = 10
export const INCOMING_POLL_MS = 15_000

const firstKobo = (o, names) => {
  for (const n of names) {
    const k = koboOrNull(o?.[n])
    if (k !== null) return k
  }
  return null
}

const intOrNull = (v) => {
  const n = typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : v
  return Number.isSafeInteger(n) && n >= 0 ? n : null
}

// ---------- summary ----------
/** merchant/summary/ -> { todayTotalKobo, todayCount, asOf } (each null when the backend did not send it). */
export function normalizeMerchantSummary(raw) {
  const o = obj(raw)
  if (!o) return null
  return {
    todayTotalKobo: firstKobo(o, ['today_total_kobo', 'today_received_kobo', 'total_today_kobo']),
    todayCount: intOrNull(o.today_count ?? o.today_transactions ?? o.today_payments),
    asOf: str(o.updated_at ?? o.as_of) || null,
  }
}

// ---------- incoming transfers ----------
/** Statuses the backend uses for "the money is in". Anything else is shown as the backend's own status, never as confirmed. */
const CONFIRMED = new Set(['successful', 'success', 'confirmed', 'completed', 'settled'])

/** One incoming transfer. Rows with no usable id/reference are dropped: a row we cannot key could be shown twice. */
export function normalizeIncomingItem(raw) {
  const o = obj(raw)
  if (!o) return null
  const reference = str(o.reference ?? o.transaction_reference ?? o.tx_reference)
  const id = str(o.id ?? reference)
  if (!id) return null
  const sender = o.sender ?? o.from
  const status = str(o.status).toLowerCase()
  const store = obj(o.store)
  return {
    key: id,
    reference,
    amountKobo: firstKobo(o, ['amount_kobo', 'amount']),
    senderName: str(o.sender_name ?? o.from_name ?? (typeof sender === 'string' ? sender : obj(sender)?.name ?? obj(sender)?.full_name)).trim(),
    storeId: str(o.store_id ?? store?.id),
    storeName: str(o.store_name ?? store?.name).trim(),
    createdAt: o.created_at ?? o.timestamp ?? o.received_at ?? null,
    status,
    confirmed: CONFIRMED.has(status) || o.confirmed === true,
  }
}

export function normalizeIncoming(data) {
  const seen = new Set()
  return listFrom(data)
    .map(normalizeIncomingItem)
    .filter((r) => r && (seen.has(r.key) ? false : seen.add(r.key)))
}

/** Keys of rows that were not in `previous` (null = first load: nothing is "new", so opening the page never announces old payments). */
export function newIncomingSince(previous, rows) {
  if (!previous) return []
  return rows.filter((r) => !previous.has(r.key))
}

// ---------- stores ----------
export function normalizeStore(raw, i = 0) {
  const o = obj(raw)
  if (!o) return null
  const id = str(o.id ?? o.code ?? o.reference)
  const name = str(o.name ?? o.store_name).trim()
  if (!id || !name) return null
  const status = str(o.status).toLowerCase()
  const inactive = o.is_active === false || o.active === false || status === 'inactive' || status === 'deactivated' || status === 'disabled'
  return {
    id,
    name,
    address: str(o.address ?? o.street).trim(),
    city: str(o.city).trim(),
    state: str(o.state).trim(),
    phone: str(o.phone ?? o.phone_number).trim(),
    active: !inactive,
    createdAt: o.created_at ?? null,
    index: i,
  }
}

export function normalizeStores(data) {
  const seen = new Set()
  return listFrom(data)
    .map(normalizeStore)
    .filter((s) => s && (seen.has(s.id) ? false : seen.add(s.id)))
}

export const addressLine = (s) => [s.address, s.city, s.state].filter(Boolean).join(', ')

// ---------- store form ----------
export const EMPTY_STORE_FORM = { name: '', address: '', city: '', state: '', phone: '', active: true }

export const storeToForm = (store) => ({
  name: store?.name || '',
  address: store?.address || '',
  city: store?.city || '',
  state: store?.state || '',
  phone: store?.phone || '',
  active: store ? store.active : true,
})

export const STORE_NAME_MAX = 80

/** Field-level validation. Returns { field: message }; empty means valid. The backend is still the authority. */
export function storeErrors(v) {
  const e = {}
  const name = v.name.trim()
  if (!name) e.name = 'Enter the store name.'
  else if (name.length < 2) e.name = 'The store name is too short.'
  else if (name.length > STORE_NAME_MAX) e.name = `Keep the store name to ${STORE_NAME_MAX} characters or fewer.`
  if (!v.address.trim()) e.address = 'Enter the store address.'
  if (!v.city.trim()) e.city = 'Enter the city or town.'
  if (!v.state.trim()) e.state = 'Enter the state.'
  if (v.phone.trim() && !normalizeNgPhone(v.phone)) e.phone = 'Enter a valid Nigerian phone number, for example 0803 123 4567.'
  return e
}

/** Request body: trimmed, phone in E.164, empty phone omitted. `status` is sent only when editing. */
export function storeBody(v, { editing = false } = {}) {
  const body = { name: v.name.trim(), address: v.address.trim(), city: v.city.trim(), state: v.state.trim() }
  const phone = normalizeNgPhone(v.phone)
  if (phone) body.phone = phone
  if (editing) body.status = v.active ? 'active' : 'inactive'
  return body
}

const FORM_FIELDS = { name: 'name', store_name: 'name', address: 'address', city: 'city', state: 'state', phone: 'phone', phone_number: 'phone' }

/**
 * Server validation errors -> { fieldErrors, formError }. Known fields land on their input; anything else (and any
 * non-field message) goes to the form-level alert so a server complaint is never silently dropped.
 */
export function mapStoreServerErrors(error) {
  const fieldErrors = {}
  const extra = []
  for (const [k, msg] of Object.entries(error?.fields || {})) {
    const target = FORM_FIELDS[k]
    if (target && !fieldErrors[target]) fieldErrors[target] = msg
    else extra.push(msg)
  }
  return { fieldErrors, extra }
}

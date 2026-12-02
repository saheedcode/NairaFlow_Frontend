// Part 15 (Disputes / "Report a problem"): every backend field guess for disputes lives in this file, so a Section A
// difference is a one-file change (plus lib/api/endpoints.js for paths). Components never read raw API fields.
// The backend is the only authority on a dispute's status; the client never moves a dispute to another status.
import { formatLagosDateTime } from '../../lib/dates.js'
import { DOC_TYPES, MB } from '../../lib/upload.js'
import { koboOrNull, listFrom } from '../dashboard/adapters.js'
import { normalizeEvents } from '../transactions/adapters.js'

export { listFrom, hasMoreOf } from '../dashboard/adapters.js'
export { nextCursorOf } from '../funding/adapters.js'

const str = (v) => (v === null || v === undefined ? '' : String(v))
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null)

// ---------- paths (the single place that knows where disputes live) ----------
/** Where every "Report a problem" button goes. Prefills the transaction. */
export const reportProblemPath = (reference) => `/dashboard/disputes/new${reference ? `?transaction=${encodeURIComponent(reference)}` : ''}`
export const disputeDetailPath = (reference) => `/dashboard/disputes/${encodeURIComponent(reference)}`
export const DISPUTES_PATH = '/dashboard/disputes'

// ---------- statuses ----------
export const DISPUTE_STATUSES = ['logged', 'inquiry', 'verified', 'refunded', 'escalated', 'rejected']
/** Finished for good. Everything else (including a status we do not know) counts as OPEN, which blocks a duplicate report. */
export const DISPUTE_TERMINAL = ['refunded', 'rejected']

export const DISPUTE_STATUS_INFO = {
  logged: { label: 'Logged', note: 'We received your report and it is in the queue.' },
  inquiry: { label: 'Inquiry', note: 'We are checking with the bank or service provider.' },
  verified: { label: 'Verified', note: 'We confirmed the problem. A refund or fix is being arranged.' },
  refunded: { label: 'Refunded', note: 'Your money has been returned to your wallet.' },
  escalated: { label: 'Escalated', note: 'A senior member of the team is handling this.' },
  rejected: { label: 'Rejected', note: 'We could not find a problem with this transaction.' },
}
export const disputeStatusLabel = (s) => DISPUTE_STATUS_INFO[s]?.label || str(s || 'Unknown').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
export const isOpenDispute = (status) => Boolean(status) && !DISPUTE_TERMINAL.includes(status)

export const STATUS_FILTERS = [{ value: '', label: 'All' }, ...DISPUTE_STATUSES.map((s) => ({ value: s, label: DISPUTE_STATUS_INFO[s].label }))]

// ---------- reasons (assumed codes; change here if Section A differs) ----------
export const REASONS = [
  { value: 'debited_failed', label: 'I was debited but the transaction failed', hint: 'Money left my wallet and nothing was delivered.' },
  { value: 'stuck_processing', label: 'It has been processing for too long', hint: 'The status has not changed for a long time.' },
  { value: 'not_received', label: 'The recipient says they did not receive it', hint: 'It shows successful but the money or service has not arrived.' },
  { value: 'duplicate_charge', label: 'I was charged more than once', hint: 'The same payment was taken twice.' },
  { value: 'wrong_amount', label: 'The wrong amount was charged', hint: '' },
  { value: 'wrong_recipient', label: 'It went to the wrong recipient', hint: '' },
  { value: 'unauthorized', label: 'I did not make this transaction', hint: 'We will treat this as urgent.' },
  { value: 'other', label: 'Something else', hint: '' },
]
export const reasonLabel = (code) => REASONS.find((r) => r.value === code)?.label || str(code).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

/** Puts the reason that fits the transaction's current status first (just ordering: the user still chooses). */
export function reasonsFor(tx) {
  const first = tx?.status === 'failed' ? 'debited_failed' : tx?.status && tx.status !== 'successful' ? 'stuck_processing' : tx?.status === 'successful' ? 'not_received' : ''
  const list = REASONS.map((r) => ({ ...r, suggested: r.value === first }))
  return [...list.filter((r) => r.suggested), ...list.filter((r) => !r.suggested)]
}

// ---------- form rules ----------
export const DESCRIPTION_MIN = 10
export const DESCRIPTION_MAX = 1000
export const ATTACHMENT_RULES = Object.freeze({ types: DOC_TYPES, maxBytes: 5 * MB })

/** Free text from the user: control characters out, line breaks kept, trimmed. It is only ever rendered as text. */
// eslint-disable-next-line no-control-regex
export const cleanText = (v) => str(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim()

/** @returns {{ reason?: string, description?: string }} empty object = valid. */
export function validateReport({ reason, description }) {
  const errors = {}
  if (!REASONS.some((r) => r.value === reason)) errors.reason = 'Choose what went wrong'
  const d = cleanText(description)
  if (!d) errors.description = 'Tell us what happened'
  else if (d.length < DESCRIPTION_MIN) errors.description = `Add a little more detail (at least ${DESCRIPTION_MIN} characters)`
  else if (d.length > DESCRIPTION_MAX) errors.description = `Use ${DESCRIPTION_MAX} characters or fewer`
  return errors
}

/** The request body. `transaction` is the reference; the attachment is only its Cloudinary public id. */
export function buildReportBody({ transaction, reason, description, attachmentPublicId }) {
  return {
    transaction: str(transaction),
    reason,
    description: cleanText(description),
    ...(attachmentPublicId ? { attachment_public_id: attachmentPublicId } : {}),
  }
}

/** Server field names -> the form's field names, so a 422 lands under the right input. */
export function mapServerFields(fields) {
  const f = obj(fields) || {}
  const out = {}
  if (f.reason) out.reason = f.reason
  if (f.description) out.description = f.description
  if (f.attachment_public_id || f.attachment) out.attachment = f.attachment_public_id || f.attachment
  if (f.transaction) out.transaction = f.transaction
  return out
}

// ---------- expectations ----------
/** Resolution time promised by the backend's settings, if it sends one. Never a number made up here. */
export function slaHoursOf(data) {
  const o = obj(data)
  const raw = o?.sla_hours ?? o?.resolution_sla_hours ?? o?.meta?.sla_hours ?? o?.meta?.resolution_sla_hours
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : null
}
export function slaText(hours) {
  if (!hours) return ''
  if (hours < 48) return `within ${Math.round(hours)} hour${Math.round(hours) === 1 ? '' : 's'}`
  const days = Math.ceil(hours / 24)
  return `within ${days} days`
}

// ---------- dispute model ----------
function normalizeMessages(raw) {
  const list = Array.isArray(raw) ? raw : []
  return list
    .map((m, i) => {
      const o = obj(m)
      const body = str(o?.body ?? o?.message ?? o?.text).trim()
      if (!o || !body) return null
      const staff = o.is_staff === true || ['staff', 'support', 'ops', 'admin', 'agent'].includes(str(o.author_role ?? o.sender ?? o.from).toLowerCase())
      return { key: str(o.id) || `m-${i}`, fromSupport: staff, body, at: o.created_at ?? o.timestamp ?? null }
    })
    .filter(Boolean)
}

/** One dispute (list row or detail). Returns null for anything without a reference. */
export function normalizeDispute(raw) {
  const o = obj(raw)
  if (!o) return null
  const reference = str(o.reference ?? o.ref ?? o.id)
  if (!reference) return null
  const tx = obj(o.transaction)
  const refund = obj(o.refund_transaction ?? o.refund)
  const status = str(o.status).toLowerCase()
  return {
    reference,
    status,
    open: isOpenDispute(status),
    reason: str(o.reason),
    reasonLabel: reasonLabel(o.reason),
    description: str(o.description),
    transactionReference: str(o.transaction_reference ?? tx?.reference ?? (typeof o.transaction === 'string' ? o.transaction : '')),
    amountKobo: koboOrNull(o.amount_kobo ?? tx?.amount_kobo),
    createdAt: o.created_at ?? null,
    updatedAt: o.updated_at ?? null,
    refundReference: str(o.refund_reference ?? refund?.reference ?? (typeof o.refund_transaction === 'string' ? o.refund_transaction : '')),
    resolutionNote: str(o.resolution_note ?? o.resolution ?? o.outcome_note),
    events: normalizeEvents(o.events ?? o.timeline ?? o.status_history),
    messages: normalizeMessages(o.messages),
    slaHours: slaHoursOf(o),
  }
}
export const normalizeDisputes = (data) => listFrom(data).map(normalizeDispute).filter(Boolean)

/** The first dispute still being handled, if any. Used to stop a second report for the same transaction. */
export const firstOpenDispute = (disputes) => (Array.isArray(disputes) ? disputes.find((d) => d.open) || null : null)

// ---------- list filters <-> URL ----------
export const disputeFiltersFromParams = (sp) => {
  const status = sp.get('status') || ''
  return { status: DISPUTE_STATUSES.includes(status) ? status : '' }
}
export const disputeParamsFromFilters = (f) => ({ status: f.status })

export const dateOf = (v) => formatLagosDateTime(v) || ''

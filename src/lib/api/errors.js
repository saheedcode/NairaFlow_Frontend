import { getErrorMessage } from '../errorMessages.js'

/**
 * Normalised API error.
 * `message` is always safe to show a user. The backend's raw text is kept in `serverMessage`.
 */
export class ApiError extends Error {
  constructor({ status = 0, code = 'unknown_error', serverMessage = '', fields = {}, extra = {}, requestId = null, retryAfter = null, isUnknownOutcome = false } = {}) {
    super('')
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.serverMessage = serverMessage
    this.fields = fields
    this.extra = extra
    this.requestId = requestId
    this.retryAfter = retryAfter
    this.isUnknownOutcome = isUnknownOutcome
    this.message = getErrorMessage(this)
  }
}

const STATUS_CODES = { 400: 'validation_error', 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 429: 'rate_limited' }
export const defaultCodeForStatus = (status) => STATUS_CODES[status] || (status >= 500 ? 'server_error' : 'unknown_error')

/**
 * Unknown outcome (Part 5): a write whose result we cannot know. Timeouts and network errors on non-GET, and gateway
 * errors (502/504) on non-GET. Never treated as a failure by the UI; callers poll the matching GET instead.
 */
export const isUnknownOutcomeFor = ({ method = 'GET', status = 0, code = '' } = {}) => {
  if (String(method).toUpperCase() === 'GET') return false
  return code === 'timeout' || code === 'network_error' || status === 502 || status === 504
}

const MAX_TEXT = 300
const HTML_LIKE = /<\s*(!doctype|html|head|body|script|div|pre|h1)\b/i

/** Plain text only: no markup, no control characters, bounded length. Returns '' for HTML-looking text (error pages). */
export function cleanText(v) {
  if (typeof v !== 'string') return ''
  if (HTML_LIKE.test(v)) return ''
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT - 1)}…` : t
}

/** First usable string anywhere inside a string | array | object. */
function firstString(v, depth = 0) {
  if (depth > 6) return ''
  if (typeof v === 'string') return cleanText(v)
  if (Array.isArray(v)) {
    for (const item of v) {
      const s = firstString(item, depth + 1)
      if (s) return s
    }
    return ''
  }
  if (v && typeof v === 'object') {
    // DRF/JWT error objects often look like { message, code }; prefer the message.
    if (typeof v.message === 'string' && cleanText(v.message)) return cleanText(v.message)
    for (const item of Object.values(v)) {
      const s = firstString(item, depth + 1)
      if (s) return s
    }
    return ''
  }
  return typeof v === 'number' || typeof v === 'boolean' ? String(v) : ''
}

const NON_FIELD = new Set(['non_field_errors', 'detail', 'code', 'messages', 'message', 'error'])

/**
 * DRF field errors -> { field: "first message" }.
 *  - {email: ["taken"]} and {email: "taken"}
 *  - nested objects/lists use dotted paths ({profile: {phone: ["bad"]}} -> "profile.phone"; list rows -> "items.0.name"),
 *    and the parent key also carries the first nested message so a form can read either.
 * Non-field keys (non_field_errors, detail, ...) are not fields.
 */
export function normalizeFields(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out = {}
  const walk = (value, path, depth) => {
    if (depth > 6) return
    if (typeof value === 'string' || Array.isArray(value) || (value && typeof value === 'object')) {
      const isLeaf = typeof value === 'string' || (Array.isArray(value) && value.every((x) => typeof x === 'string'))
      if (isLeaf) {
        const msg = firstString(value)
        if (msg) out[path] = out[path] || msg
        return
      }
      const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v]) : Object.entries(value)
      for (const [k, v] of entries) walk(v, `${path}.${k}`, depth + 1)
      const msg = firstString(value)
      if (msg && !out[path]) out[path] = msg
    }
  }
  for (const [k, v] of Object.entries(raw)) {
    if (NON_FIELD.has(k)) continue
    walk(v, k, 0)
  }
  return out
}

/**
 * Parse an error response body into {code, serverMessage, fields, extra}.
 * The contract has no common envelope; this accepts the DRF shapes:
 *   { detail }, { detail, code }, { field: [msgs] }, { non_field_errors: [..] }, ["msg", ...], nested field errors,
 * (and, for legacy fixtures only, `{ error: { code, message, fields } }`). Non-JSON/HTML bodies never reach here
 * (client.readBody returns null) and HTML-looking strings are dropped by cleanText.
 */
export function parseErrorBody(body, status) {
  const fallbackCode = defaultCodeForStatus(status)
  const empty = { code: fallbackCode, serverMessage: '', fields: {}, extra: {} }
  if (body == null) return empty
  if (typeof body === 'string') return { ...empty, serverMessage: cleanText(body) }
  if (Array.isArray(body)) return { ...empty, serverMessage: firstString(body) }
  if (typeof body !== 'object') return empty

  const e = body.error && typeof body.error === 'object' && !Array.isArray(body.error) ? body.error : body
  const explicitCode = typeof e.code === 'string' && e.code ? e.code : typeof body.code === 'string' && body.code ? body.code : ''

  const serverMessage =
    firstString(e.detail) ||
    firstString(e.message) ||
    firstString(body.detail) ||
    firstString(e.non_field_errors) ||
    (typeof body.error === 'string' ? cleanText(body.error) : '')

  let fields = normalizeFields(e.fields ?? e.details ?? e.errors)
  if (!Object.keys(fields).length) fields = normalizeFields(e)
  const extra = e.extra && typeof e.extra === 'object' && !Array.isArray(e.extra) ? e.extra : {}

  const hasFields = Object.keys(fields).length > 0
  const code = explicitCode || (hasFields && status === 400 ? 'validation_error' : fallbackCode)
  return { code, serverMessage, fields, extra }
}

/** Retry-After as whole seconds (accepts delta-seconds or an HTTP date). null when absent/invalid. */
export function parseRetryAfter(value, now = Date.now()) {
  if (value == null || value === '') return null
  const asNumber = Number(value)
  if (Number.isFinite(asNumber)) return Math.max(0, Math.ceil(asNumber))
  const when = Date.parse(value)
  return Number.isNaN(when) ? null : Math.max(0, Math.ceil((when - now) / 1000))
}

/** DRF throttling says "Expected available in 42 seconds." in `detail`; used only when the header is missing. */
export function retryAfterFromText(text) {
  const m = /available in (\d+) second/i.exec(text || '')
  return m ? Number(m[1]) : null
}

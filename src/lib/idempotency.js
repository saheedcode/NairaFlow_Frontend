export function newIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** JSON with sorted keys: equal form values always give the same fingerprint. */
export function stableStringify(value) {
  if (value === undefined) return ''
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? ''
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`
}

export const isInProgressError = (e) => e?.status === 409 && e?.code === 'request_in_progress'
export const isUnknownOutcomeError = (e) => e?.isUnknownOutcome === true

/**
 * A DEFINITIVE rejection means the server answered with a final 4xx, so the next attempt needs a NEW key
 * (a stored failure could otherwise be replayed). Network/timeout, 5xx, 408, 429 and "in progress" keep the key.
 */
export function isDefinitiveError(e) {
  const s = e?.status
  if (typeof s !== 'number' || s < 400 || s >= 500) return false
  if (s === 408 || s === 429) return false
  if (isInProgressError(e)) return false
  return true
}

/** Accepts `{data, replayed}` (api withMeta result) or a plain value. */
export function unwrapResult(out) {
  if (out && typeof out === 'object' && 'data' in out && 'replayed' in out) return { data: out.data, replayed: !!out.replayed }
  return { data: out, replayed: false }
}

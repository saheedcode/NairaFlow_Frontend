// Nigerian mobile numbers. Accepts 0803..., 803..., 234803..., +234803... (spaces, dashes, brackets ignored).
// Returns E.164 (+234XXXXXXXXXX) or null. Prefix rule matches the existing signup check: [789][01] + 8 digits.

export function normalizeNgPhone(input) {
  const raw = String(input ?? '').replace(/[\s\-().]/g, '')
  const m = raw.match(/^(?:\+?234|0)?([789][01]\d{8})$/)
  return m ? `+234${m[1]}` : null
}

/**
 * Registration format (docs/FRONTEND-API-ROUTES.md example "2348000000000"): digits with country code, no "+".
 * 0803 123 4567 / +234 803 123 4567 / 8031234567 -> "2348031234567". null when not a valid Nigerian mobile number.
 */
export function toApiPhone(input) {
  const e164 = normalizeNgPhone(input)
  return e164 ? e164.slice(1) : null
}

export const isNgPhone = (input) => normalizeNgPhone(input) !== null

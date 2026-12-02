// Turn an ApiError from an auth endpoint into { fields, form } for the screen.
// Backend field names are mapped to the form's field names (Section A may use full_name/phone_number etc.).
const FIELD_ALIASES = { full_name: 'name', phone_number: 'phone', new_password: 'password', password1: 'password', password2: 'confirm', password_confirm: 'confirm' }

export function mapAuthError(err, knownFields = []) {
  const fields = {}
  for (const [k, v] of Object.entries(err?.fields || {})) {
    const key = FIELD_ALIASES[k] || k
    if (key === 'non_field_errors' || key === 'detail' || (knownFields.length && !knownFields.includes(key))) continue
    fields[key] = v
  }
  const hasFields = Object.keys(fields).length > 0
  // Field errors speak for themselves. For a 400/non-field auth response, prefer the backend detail when safe.
  if (hasFields && err.code === 'validation_error') return { fields, form: '' }
  const safeServerMessage = err?.status === 400 ? err?.serverMessage : ''
  return { fields, form: safeServerMessage || err?.message || 'Something went wrong. Please try again.' }
}

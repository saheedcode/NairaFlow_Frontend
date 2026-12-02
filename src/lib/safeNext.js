// Post-login redirect targets must be same-origin app paths. Anything else is dropped (open-redirect guard).

/** @returns {string|null} a safe in-app path, or null */
export function safeNext(value) {
  if (typeof value !== 'string' || !value) return null
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  for (let i = 0; i < value.length; i++) if (value.charCodeAt(i) < 32) return null // control chars
  // Never bounce back into the auth screens.
  if (/^\/(login|signup|forgot-password|reset-password)(\/|\?|$)/.test(value)) return null
  return value
}

export const nextFromSearch = (search) => safeNext(new URLSearchParams(search).get('next'))

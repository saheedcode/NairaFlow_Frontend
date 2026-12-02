// Client-side password guidance. The backend is the authority; these rules only help the user.

export const PASSWORD_MIN = 8

/** @returns {string|null} an error message, or null when acceptable */
export function validatePassword(pw) {
  if (!pw) return 'Enter a password'
  if (pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters`
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use a mix of letters and numbers'
  return null
}

const LABELS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong']

/** @returns {{ score: 0|1|2|3|4, label: string }} score 0 for empty input */
export function passwordStrength(pw) {
  if (!pw) return { score: 0, label: '' }
  let points = 0
  if (pw.length >= PASSWORD_MIN) points++
  if (pw.length >= 12) points++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) points++
  if (/\d/.test(pw)) points++
  if (/[^A-Za-z0-9]/.test(pw)) points++
  if (pw.length < PASSWORD_MIN) points = Math.min(points, 1)
  if (/^(.)\1+$/.test(pw) || /^(password|12345678|qwertyui)/i.test(pw)) points = Math.min(points, 1)
  const score = Math.max(1, Math.min(4, points - (points >= 5 ? 1 : 0)))
  return { score, label: LABELS[score] }
}

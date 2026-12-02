// Part 14: every backend field guess for profile, settings and notifications lives here, so a Section A difference is a
// one-file change. The backend is the authority; these helpers only normalise what it returns and validate input to help the user.
import { normalizeNgPhone } from '../../lib/phone.js'
import { formatLagosDateTime, lagosDayKey } from '../../lib/dates.js'
import { IMAGE_TYPES, MB } from '../../lib/upload.js'

export { listFrom, hasMoreOf } from '../dashboard/adapters.js'
export { nextCursorOf } from '../funding/adapters.js'

/** Optional features answer 404/405/501 (or code not_implemented) when the backend does not have them: the UI then hides them. */
export function isUnsupportedError(err) {
  if (!err || typeof err !== 'object') return false
  return err.status === 404 || err.status === 405 || err.status === 501 || err.code === 'not_implemented'
}

// ---------- profile ----------
export const NAME_MAX = 100
export const AVATAR_RULES = Object.freeze({ types: IMAGE_TYPES, maxBytes: 2 * MB })

/** The signed-in user (auth/me/ = {id, email, phone, full_name, role}) as the profile screens need it. Unknown fields stay empty/null, never invented. */
export function normalizeProfile(user) {
  const u = user && typeof user === 'object' ? user : {}
  return {
    name: String(u.full_name || u.name || '').trim(),
    email: String(u.email || ''),
    phone: String(u.phone || u.phone_number || ''),
    createdAt: u.created_at || u.date_joined || null,
    lastLogin: u.last_login || null,
  }
}

export { initialsOf } from '../../lib/initials.js'

export function validateName(value) {
  const v = String(value ?? '').trim()
  if (!v) return 'Enter your full name'
  if (v.length < 2) return 'Your name looks too short'
  if (v.length > NAME_MAX) return `Use ${NAME_MAX} characters or fewer`
  return null
}

export function validatePhone(value) {
  if (!String(value ?? '').trim()) return 'Enter your phone number'
  return normalizeNgPhone(value) ? null : 'Enter a valid Nigerian phone number, e.g. 0803 123 4567'
}

/**
 * Compare the form with the saved profile.
 * @returns {{ errors: {name?: string, phone?: string}, changes: {full_name?: string, phone?: string}, phoneChanged: boolean }}
 * `changes` holds only what differs (PATCH semantics); the phone is sent in E.164.
 */
export function profileChanges(saved, draft) {
  const errors = {}
  const nameErr = validateName(draft.name)
  const phoneErr = validatePhone(draft.phone)
  if (nameErr) errors.name = nameErr
  if (phoneErr) errors.phone = phoneErr
  const changes = {}
  const name = String(draft.name ?? '').trim()
  if (!nameErr && name !== saved.name) changes.full_name = name
  const phone = phoneErr ? null : normalizeNgPhone(draft.phone)
  const savedPhone = normalizeNgPhone(saved.phone) || saved.phone
  const phoneChanged = Boolean(phone) && phone !== savedPhone
  if (phoneChanged) changes.phone = phone
  return { errors, changes, phoneChanged }
}

/** Whole months between a date and now (never negative); null when the date is missing/invalid. */
export function monthsSince(iso, now = new Date()) {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return null
  const months = (now.getUTCFullYear() - d.getUTCFullYear()) * 12 + (now.getUTCMonth() - d.getUTCMonth()) - (now.getUTCDate() < d.getUTCDate() ? 1 : 0)
  return Math.max(0, months)
}

export const memberSince = (iso) => {
  const s = iso ? formatLagosDateTime(iso) : ''
  return s ? s.split(' • ')[0] : ''
}

// ---------- password / PIN ----------
export const PIN_LENGTH = 4 // (assumed) Section A may allow 4-6 digits; change here.
export const digitsOnly = (v, max = PIN_LENGTH) => String(v ?? '').replace(/\D/g, '').slice(0, max)
export const pinError = (v) => (new RegExp(`^\\d{${PIN_LENGTH}}$`).test(String(v ?? '')) ? null : `Enter exactly ${PIN_LENGTH} digits`)
/** Obvious PINs the backend may also refuse: all the same digit, or a straight run. */
export const isWeakPin = (v) => /^(\d)\1+$/.test(v) || '0123456789'.includes(v) || '9876543210'.includes(v)

// ---------- preferences ----------
/** The switches the UI knows how to label. A switch only renders when the backend returned that key as a boolean. */
export const PREF_DEFS = Object.freeze({
  email_notifications: { group: 'channel', title: 'Email', note: 'Receipts and account updates' },
  push_notifications: { group: 'channel', title: 'Push notifications', note: 'Alerts on your phone' },
  sms_notifications: { group: 'channel', title: 'SMS alerts', note: 'Text messages for transactions' },
  login_alerts: { group: 'security', title: 'Login alerts', note: 'Get notified of new sign-ins' },
  transaction_alerts: { group: 'category', title: 'Transaction Alerts', note: 'Get notified about transactions' },
  security_alerts: { group: 'category', title: 'Security Alerts', note: 'Receive security notifications' },
  promotions: { group: 'category', title: 'Promotions', note: 'Get offers and special deals' },
  system_updates: { group: 'category', title: 'System Updates', note: 'Get system maintenance info' },
})

/** @returns {Array<{key: string, value: boolean, title: string, note: string, group: string}>} only supported keys, in a stable order */
export function preferenceItems(data, group) {
  if (!data || typeof data !== 'object') return []
  return Object.entries(PREF_DEFS)
    .filter(([key, def]) => typeof data[key] === 'boolean' && (!group || def.group === group))
    .map(([key, def]) => ({ key, value: data[key], ...def }))
}
export const hasPreferences = (data) => preferenceItems(data).length > 0

// ---------- sessions ----------
export function normalizeSession(raw) {
  if (!raw || typeof raw !== 'object' || raw.id === undefined || raw.id === null) return null
  const device = String(raw.device || raw.device_name || raw.user_agent || 'Unknown device').slice(0, 120)
  const bits = [raw.location, raw.last_active ? formatLagosDateTime(raw.last_active) : ''].filter(Boolean)
  return { id: String(raw.id), device, note: raw.current ? ['This device', ...bits].join(' • ') : bits.join(' • '), current: raw.current === true, mobile: /iphone|android|mobile|ipad/i.test(device) }
}

// ---------- notifications ----------
export const NOTIFICATION_TYPES = Object.freeze({
  transaction: { label: 'Transactions', pill: 'Transaction' },
  security: { label: 'Security', pill: 'Security' },
  promotion: { label: 'Promotions', pill: 'Promotion' },
  system: { label: 'System', pill: 'System' },
})

const TYPE_ALIASES = [
  [/^(transaction|transfer|funding|payment|bill|airtime|credit|debit)/, 'transaction'],
  [/^(security|login|auth|kyc|password|pin)/, 'security'],
  [/^(promo|offer|marketing|reward)/, 'promotion'],
]
export function canonicalType(type) {
  const t = String(type || '').toLowerCase()
  return TYPE_ALIASES.find(([re]) => re.test(t))?.[1] || 'system'
}

const isRead = (raw) => {
  if (typeof raw.is_read === 'boolean') return raw.is_read
  if (typeof raw.read === 'boolean') return raw.read
  if (typeof raw.unread === 'boolean') return !raw.unread
  if ('read_at' in raw) return Boolean(raw.read_at)
  return false
}

/** Only same-app paths are followed from server data; anything else is ignored (no open redirects). */
const internalPath = (v) => (typeof v === 'string' && /^\/(dashboard|staff)(\/|$)/.test(v) && !v.includes('//') ? v : '')

/** The page a notification points at: its transaction, or an explicit same-app link. Empty when there is none. */
export function notificationLink(raw) {
  const dispute = raw?.data?.dispute_reference || raw?.dispute_reference
  if (dispute) return `/dashboard/disputes/${encodeURIComponent(String(dispute))}`
  const ref = raw?.data?.transaction_reference || raw?.transaction_reference || raw?.data?.reference
  if (ref) return `/dashboard/transactions/${encodeURIComponent(String(ref))}`
  return internalPath(raw?.link) || internalPath(raw?.data?.link) || ''
}

export function normalizeNotification(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = raw.id ?? raw.uuid ?? raw.reference
  if (id === undefined || id === null || id === '') return null
  return {
    id: String(id),
    type: canonicalType(raw.type ?? raw.category),
    title: String(raw.title || raw.subject || 'Notification'),
    body: String(raw.body || raw.message || raw.description || ''),
    createdAt: raw.created_at || raw.timestamp || null,
    read: isRead(raw),
    link: notificationLink(raw),
  }
}

export const normalizeNotifications = (list) => (Array.isArray(list) ? list : []).map(normalizeNotification).filter(Boolean)

/** "Just now", "5 minutes ago", "2 hours ago", "3 days ago", then a Lagos date. Future/invalid -> the formatted date or "". */
export function relativeTime(iso, now = new Date()) {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  const sec = Math.floor((now.getTime() - d.getTime()) / 1000)
  if (sec < 0) return formatLagosDateTime(d)
  if (sec < 60) return 'Just now'
  const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'} ago`
  if (sec < 3600) return plural(Math.floor(sec / 60), 'minute')
  if (sec < 86400) return plural(Math.floor(sec / 3600), 'hour')
  if (sec < 7 * 86400) return plural(Math.floor(sec / 86400), 'day')
  return formatLagosDateTime(d)
}

export const isToday = (iso, now = new Date()) => Boolean(iso) && lagosDayKey(iso) === lagosDayKey(now)

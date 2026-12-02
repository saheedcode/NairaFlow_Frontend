// Dates are shown and bucketed in Lagos time (Africa/Lagos is UTC+1 all year, no daylight saving).
const TZ = 'Africa/Lagos'

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const partsFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
const labelFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })

const toDate = (input) => {
  const d = input instanceof Date ? input : new Date(input)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Any date/ISO string -> "YYYY-MM-DD" on the Lagos calendar, or null. */
export function lagosDayKey(input) {
  const d = toDate(input)
  return d ? dayFmt.format(d) : null
}

/** "Nov 28, 2026 • 2:45 PM" in Lagos time. Unparseable input -> "". */
export function formatLagosDateTime(input) {
  const d = toDate(input)
  if (!d) return ''
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]))
  return `${p.month} ${p.day}, ${p.year} • ${p.hour}:${p.minute} ${String(p.dayPeriod || '').toUpperCase()}`.trim()
}

/** The last `n` Lagos calendar days ending today, oldest first, as "YYYY-MM-DD" keys. */
export function lastDayKeys(n, now = new Date()) {
  const today = lagosDayKey(now)
  const [y, m, d] = today.split('-').map(Number)
  const keys = []
  for (let i = n - 1; i >= 0; i--) {
    const t = new Date(Date.UTC(y, m - 1, d - i))
    keys.push(t.toISOString().slice(0, 10))
  }
  return keys
}

/** "2026-11-08" -> "Nov 8". */
export function shortDayLabel(key) {
  const [y, m, d] = String(key).split('-').map(Number)
  return labelFmt.format(new Date(Date.UTC(y, m - 1, d)))
}

const dateOnlyFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric' })
const dayNumber = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

/**
 * "Just now", "5 min ago", "3 hr ago", "Yesterday", "3 days ago", then "Nov 3, 2026" (Lagos calendar).
 * Display only: pair it with the exact time in a title/<time dateTime>. Unparseable -> "".
 */
export function formatRelative(input, now = new Date()) {
  const d = toDate(input)
  if (!d) return ''
  const mins = Math.floor((now.getTime() - d.getTime()) / 60_000)
  if (mins < 1) return mins < -5 ? dateOnlyFmt.format(d) : 'Just now' // a timestamp in the future is a clock skew, not "in 3 hours"
  if (mins < 60) return `${mins} min ago`
  const days = dayNumber(lagosDayKey(now)) - dayNumber(lagosDayKey(d))
  if (days <= 0) return `${Math.floor(mins / 60)} hr ago`
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return dateOnlyFmt.format(d)
}

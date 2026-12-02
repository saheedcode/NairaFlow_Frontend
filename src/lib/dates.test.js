import { describe, expect, it } from 'vitest'
import { formatLagosDateTime, formatRelative, lagosDayKey, lastDayKeys, shortDayLabel } from './dates.js'

describe('Lagos dates', () => {
  it('formats in Lagos time (UTC+1)', () => {
    expect(formatLagosDateTime('2026-11-28T13:45:00Z')).toBe('Nov 28, 2026 • 2:45 PM')
    expect(formatLagosDateTime('2026-11-28T00:05:00Z')).toBe('Nov 28, 2026 • 1:05 AM')
  })

  it('returns an empty string for unparseable input', () => {
    expect(formatLagosDateTime('not a date')).toBe('')
    expect(formatLagosDateTime(undefined)).toBe('')
  })

  it('buckets late-evening UTC into the NEXT Lagos day', () => {
    expect(lagosDayKey('2026-11-28T22:59:00Z')).toBe('2026-11-28')
    expect(lagosDayKey('2026-11-28T23:00:00Z')).toBe('2026-11-29')
    expect(lagosDayKey('garbage')).toBeNull()
  })

  it('lists the last n days oldest first, across a month boundary', () => {
    expect(lastDayKeys(3, new Date('2026-12-01T10:00:00Z'))).toEqual(['2026-11-29', '2026-11-30', '2026-12-01'])
    expect(lastDayKeys(30, new Date('2026-11-28T12:00:00Z'))).toHaveLength(30)
  })

  it('labels a day key', () => {
    expect(shortDayLabel('2026-11-08')).toBe('Nov 8')
  })
})

describe('formatRelative', () => {
  const now = new Date('2026-11-28T12:00:00Z') // 1:00 PM in Lagos
  it('uses minutes, hours, yesterday, days, then a date', () => {
    expect(formatRelative('2026-11-28T11:59:40Z', now)).toBe('Just now')
    expect(formatRelative('2026-11-28T11:45:00Z', now)).toBe('15 min ago')
    expect(formatRelative('2026-11-28T08:00:00Z', now)).toBe('4 hr ago')
    expect(formatRelative('2026-11-27T10:00:00Z', now)).toBe('Yesterday')
    expect(formatRelative('2026-11-24T10:00:00Z', now)).toBe('4 days ago')
    expect(formatRelative('2026-11-01T10:00:00Z', now)).toBe('Nov 1, 2026')
  })
  it('uses the Lagos calendar for "yesterday"', () => {
    // 23:30 UTC on the 27th is already the 28th in Lagos, so 3 hours before "now" is the same Lagos day
    expect(formatRelative('2026-11-27T23:30:00Z', now)).toBe('12 hr ago')
  })
  it('is empty for bad input and calm about small clock skew', () => {
    expect(formatRelative('nope', now)).toBe('')
    expect(formatRelative('2026-11-28T12:02:00Z', now)).toBe('Just now')
  })
})

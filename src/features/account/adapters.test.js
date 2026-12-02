import { describe, expect, it } from 'vitest'
import {
  canonicalType, digitsOnly, initialsOf, isToday, isUnsupportedError, isWeakPin, monthsSince, normalizeNotification, normalizeProfile, normalizeSession,
  notificationLink, pinError, preferenceItems, profileChanges, relativeTime, validateName, validatePhone,
} from './adapters.js'

describe('isUnsupportedError', () => {
  it('treats 404/405/501 and not_implemented as "backend does not have it"', () => {
    for (const e of [{ status: 404 }, { status: 405 }, { status: 501 }, { code: 'not_implemented', status: 400 }]) expect(isUnsupportedError(e)).toBe(true)
  })
  it('does not treat real failures as unsupported', () => {
    for (const e of [{ status: 500 }, { status: 401 }, { status: 0, code: 'network_error' }, null, undefined]) expect(isUnsupportedError(e)).toBe(false)
  })
})

describe('normalizeProfile', () => {
  it('reads the user and never invents fields', () => {
    const p = normalizeProfile({ full_name: ' Ada Obi ', email: 'a@b.co', phone: '+2348012345678', email_verified: true, avatar_url: 'https://x/a.png' })
    expect(p).toMatchObject({ name: 'Ada Obi', email: 'a@b.co', phone: '+2348012345678', createdAt: null, lastLogin: null })
  })
  it('ignores fields the user object does not have (verification flags, avatar)', () => {
    const p = normalizeProfile({ full_name: 'Ada', email_verified: true, phone_verified: true, avatar_url: 'https://x/a.png' })
    expect(p).not.toHaveProperty('emailVerified')
    expect(p).not.toHaveProperty('phoneVerified')
    expect(p).not.toHaveProperty('avatarUrl')
    expect(normalizeProfile(null).name).toBe('')
  })
})

describe('initialsOf', () => {
  it('uses first and last name', () => {
    expect(initialsOf('Ada Obi')).toBe('AO')
    expect(initialsOf('Samotu Saheed Adeitan')).toBe('SA')
    expect(initialsOf('ada')).toBe('A')
    expect(initialsOf('')).toBe('?')
  })
})

describe('profile validation', () => {
  it('validates the name', () => {
    expect(validateName('')).toBe('Enter your full name')
    expect(validateName(' A ')).toMatch(/too short/)
    expect(validateName('x'.repeat(101))).toMatch(/100/)
    expect(validateName('Ada Obi')).toBeNull()
  })
  it('validates Nigerian phone numbers in every common format', () => {
    for (const ok of ['08031234567', '+2348031234567', '2348031234567', '0803 123 4567', '803-123-4567']) expect(validatePhone(ok)).toBeNull()
    for (const bad of ['', '123', '0603123456', 'abcdefghijk']) expect(validatePhone(bad)).toBeTruthy()
  })
  it('sends only what changed, with the phone in E.164', () => {
    const saved = { name: 'Ada Obi', phone: '+2348012345678' }
    expect(profileChanges(saved, { name: 'Ada Obi', phone: '0801 234 5678' })).toMatchObject({ changes: {}, phoneChanged: false, errors: {} })
    expect(profileChanges(saved, { name: 'Ada Okafor', phone: '+2348012345678' }).changes).toEqual({ full_name: 'Ada Okafor' })
    const both = profileChanges(saved, { name: 'Ada Okafor', phone: '08031234567' })
    expect(both.changes).toEqual({ full_name: 'Ada Okafor', phone: '+2348031234567' })
    expect(both.phoneChanged).toBe(true)
  })
  it('reports field errors and sends nothing for the invalid field', () => {
    const r = profileChanges({ name: 'Ada Obi', phone: '+2348012345678' }, { name: '', phone: '12' })
    expect(Object.keys(r.errors).sort()).toEqual(['name', 'phone'])
    expect(r.changes).toEqual({})
  })
})

describe('monthsSince', () => {
  const now = new Date('2026-11-29T10:00:00Z')
  it('counts whole months', () => {
    expect(monthsSince('2025-12-01T00:00:00Z', now)).toBe(11)
    expect(monthsSince('2025-12-30T00:00:00Z', now)).toBe(10)
    expect(monthsSince('2026-11-01T00:00:00Z', now)).toBe(0)
  })
  it('is null for missing or invalid dates, and never negative', () => {
    expect(monthsSince(null, now)).toBeNull()
    expect(monthsSince('nope', now)).toBeNull()
    expect(monthsSince('2027-05-01T00:00:00Z', now)).toBe(0)
  })
})

describe('PIN helpers', () => {
  it('keeps digits only and caps the length', () => {
    expect(digitsOnly('a1b2c3d4e5')).toBe('1234')
  })
  it('needs exactly 4 digits', () => {
    expect(pinError('1234')).toBeNull()
    expect(pinError('123')).toMatch(/4 digits/)
    expect(pinError('12345')).toMatch(/4 digits/)
  })
  it('flags obvious PINs', () => {
    for (const w of ['1111', '0000', '1234', '4321']) expect(isWeakPin(w)).toBe(true)
    expect(isWeakPin('4826')).toBe(false)
  })
})

describe('preferenceItems', () => {
  const data = { email_notifications: true, push_notifications: false, login_alerts: true, transaction_alerts: false, two_factor: true, language: 'en' }
  it('lists only known switches the backend returned as booleans', () => {
    expect(preferenceItems(data).map((i) => i.key)).toEqual(['email_notifications', 'push_notifications', 'login_alerts', 'transaction_alerts'])
  })
  it('can filter by group and tolerates junk', () => {
    expect(preferenceItems(data, 'channel').map((i) => i.key)).toEqual(['email_notifications', 'push_notifications'])
    expect(preferenceItems({ email_notifications: 'yes' })).toEqual([])
    expect(preferenceItems(null)).toEqual([])
  })
})

describe('normalizeSession', () => {
  it('marks the current device and detects phones', () => {
    expect(normalizeSession({ id: 1, device: 'Chrome on Windows', current: true, location: 'Lagos' })).toMatchObject({ id: '1', current: true, mobile: false, note: 'This device • Lagos' })
    expect(normalizeSession({ id: 2, device: 'iPhone 15' })).toMatchObject({ current: false, mobile: true })
  })
  it('drops entries without an id', () => {
    expect(normalizeSession({ device: 'x' })).toBeNull()
    expect(normalizeSession(null)).toBeNull()
  })
})

describe('notifications', () => {
  it('maps backend types onto the four categories', () => {
    expect(canonicalType('transaction_credit')).toBe('transaction')
    expect(canonicalType('LOGIN_ALERT')).toBe('security')
    expect(canonicalType('promo')).toBe('promotion')
    expect(canonicalType('maintenance')).toBe('system')
    expect(canonicalType(undefined)).toBe('system')
  })
  it('reads the read flag from any of the usual shapes', () => {
    expect(normalizeNotification({ id: 1, is_read: true }).read).toBe(true)
    expect(normalizeNotification({ id: 1, read: false }).read).toBe(false)
    expect(normalizeNotification({ id: 1, unread: true }).read).toBe(false)
    expect(normalizeNotification({ id: 1, read_at: '2026-11-01T00:00:00Z' }).read).toBe(true)
    expect(normalizeNotification({ id: 1, read_at: null }).read).toBe(false)
    expect(normalizeNotification({ id: 1 }).read).toBe(false)
  })
  it('skips entries without an id', () => {
    expect(normalizeNotification({ title: 'x' })).toBeNull()
  })
  it('links to the transaction, or to a same-app path, and nothing else', () => {
    expect(notificationLink({ data: { transaction_reference: 'NF 1/2' } })).toBe('/dashboard/transactions/NF%201%2F2')
    expect(notificationLink({ link: '/dashboard/kyc' })).toBe('/dashboard/kyc')
    expect(notificationLink({ link: 'https://evil.example/' })).toBe('')
    expect(notificationLink({ link: '//evil.example' })).toBe('')
    expect(notificationLink({ link: '/dashboard//evil' })).toBe('')
    expect(notificationLink({})).toBe('')
  })
  it('describes time relatively', () => {
    const now = new Date('2026-11-29T12:00:00Z')
    expect(relativeTime('2026-11-29T11:59:40Z', now)).toBe('Just now')
    expect(relativeTime('2026-11-29T11:55:00Z', now)).toBe('5 minutes ago')
    expect(relativeTime('2026-11-29T11:00:00Z', now)).toBe('1 hour ago')
    expect(relativeTime('2026-11-27T12:00:00Z', now)).toBe('2 days ago')
    expect(relativeTime('2026-11-01T12:00:00Z', now)).toMatch(/Nov 1, 2026/)
    expect(relativeTime('garbage', now)).toBe('')
    expect(relativeTime(null, now)).toBe('')
  })
  it('knows what "today" is on the Lagos calendar', () => {
    const now = new Date('2026-11-29T12:00:00Z')
    expect(isToday('2026-11-29T00:30:00Z', now)).toBe(true)
    expect(isToday('2026-11-28T12:00:00Z', now)).toBe(false)
    expect(isToday(null, now)).toBe(false)
  })
})

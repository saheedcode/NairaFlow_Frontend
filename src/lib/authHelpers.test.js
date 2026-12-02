import { describe, expect, it } from 'vitest'
import { safeNext, nextFromSearch } from './safeNext.js'
import { normalizeNgPhone } from './phone.js'
import { passwordStrength, validatePassword } from './password.js'

describe('safeNext', () => {
  it('accepts in-app paths', () => {
    expect(safeNext('/dashboard/send?x=1')).toBe('/dashboard/send?x=1')
  })
  it.each(['https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)', '', null, undefined, '/login', '/signup?next=/x', '/dash\nboard'])('rejects %s', (v) => {
    expect(safeNext(v)).toBeNull()
  })
  it('reads ?next= from a search string', () => {
    expect(nextFromSearch('?next=%2Fdashboard%2Ftransactions')).toBe('/dashboard/transactions')
    expect(nextFromSearch('?next=https%3A%2F%2Fevil.com')).toBeNull()
  })
})

describe('normalizeNgPhone', () => {
  it.each([
    ['08031234567', '+2348031234567'],
    ['0803 123 4567', '+2348031234567'],
    ['+234 803 123 4567', '+2348031234567'],
    ['2348031234567', '+2348031234567'],
    ['8031234567', '+2348031234567'],
    ['0903-123-4567', '+2349031234567'],
  ])('%s -> %s', (input, out) => expect(normalizeNgPhone(input)).toBe(out))
  it.each(['0603123456', '080312345', '0803123456789', 'abc', '', null])('rejects %s', (v) => expect(normalizeNgPhone(v)).toBeNull())
})

describe('password rules', () => {
  it('validates', () => {
    expect(validatePassword('')).toMatch(/Enter/)
    expect(validatePassword('short1')).toMatch(/8 characters/)
    expect(validatePassword('onlyletters')).toMatch(/letters and numbers/)
    expect(validatePassword('12345678')).toMatch(/letters and numbers/)
    expect(validatePassword('goodpass1')).toBeNull()
  })
  it('scores strength with a text label', () => {
    expect(passwordStrength('').score).toBe(0)
    expect(passwordStrength('abc').label).toBe('Weak')
    expect(passwordStrength('password').score).toBe(1)
    expect(passwordStrength('Tr0ub4dor&3xyz!').score).toBe(4)
    expect(passwordStrength('Tr0ub4dor&3xyz!').label).toBe('Strong')
  })
})

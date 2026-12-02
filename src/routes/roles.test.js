import { describe, expect, it } from 'vitest'
import { ROLE_HOME, ROLE_LABEL, STAFF_ONLY_ROLES, isKnownRole, roleHome, roleLabel } from './roles.js'

const ROLES = ['customer', 'merchant', 'agent', 'admin', 'ops', 'compliance', 'support', 'cashier']

describe('roles', () => {
  it('knows exactly the eight backend roles, each with a home and a label', () => {
    expect(Object.keys(ROLE_HOME).sort()).toEqual([...ROLES].sort())
    expect(Object.keys(ROLE_LABEL).sort()).toEqual([...ROLES].sort())
  })

  it.each([
    ['customer', '/dashboard'], ['merchant', '/dashboard'], ['agent', '/dashboard'], ['admin', '/admin'],
    ['compliance', '/compliance'], ['ops', '/staff'], ['support', '/staff'], ['cashier', '/staff'],
  ])('%s lands on %s', (role, path) => expect(roleHome(role)).toBe(path))

  it('unknown, missing and prototype-looking roles fall back to /dashboard and the customer label', () => {
    for (const role of ['wizard', '', null, undefined, 'constructor', '__proto__', 'toString']) {
      expect(isKnownRole(role)).toBe(false)
      expect(roleHome(role)).toBe('/dashboard')
      expect(roleLabel(role)).toBe('Customer')
    }
  })

  it('staff-only roles are exactly the ones without a customer wallet', () => {
    expect([...STAFF_ONLY_ROLES].sort()).toEqual(['cashier', 'compliance', 'ops', 'support'])
  })
})

import { describe, expect, it } from 'vitest'
import { navItemsForRole, navSectionsForRole, WALLET_ROLES } from './nav.js'
import { FEATURES } from '../lib/features.js'
import { ROLE_HOME } from './roles.js'
import { formatTitle, titleForPath } from '../lib/routeMeta.js'

const labels = (role) => navItemsForRole(role).map((i) => i.label)

describe('navSectionsForRole', () => {
  it('customer gets the wallet features and account pages', () => {
    expect(labels('customer')).toEqual([
      'Dashboard', 'Transactions', 'Statement', 'Send Money', 'Withdraw to Bank', 'Pay Bills', 'Buy Airtime & Data', 'Fund Wallet', 'Cards Management', 'Loans',
      'Notifications', 'My Reports', 'Profile', 'Verification', 'Settings & Security', 'Help & Support',
    ])
  })

  it('merchant = customer features + a Business section whose entries are both Soon', () => {
    expect(labels('merchant')).toEqual(expect.arrayContaining([...labels('customer'), 'Stores', 'Business Tools']))
    const business = navSectionsForRole('merchant').find((s) => s.title === 'Business')
    expect(business.items.map((i) => i.to)).toEqual(['/dashboard/stores', '/dashboard/business'])
    expect(business.items.every((i) => i.soon)).toBe(true)
  })

  it('only merchants get the Stores entry', () => {
    for (const role of ['customer', 'agent', 'cashier', 'admin']) expect(navItemsForRole(role).some((i) => i.to === '/dashboard/stores')).toBe(false)
  })

  it('cashier, ops and support see ONLY the staff notice; compliance only its own page: no wallet, settings or profile entries', () => {
    for (const role of ['cashier', 'ops', 'support']) expect(navItemsForRole(role).map((i) => i.to)).toEqual(['/staff'])
    expect(navItemsForRole('compliance').map((i) => i.to)).toEqual(['/compliance'])
  })

  it('admin sees admin areas and none of the customer money screens', () => {
    const to = navItemsForRole('admin').map((i) => i.to)
    expect(to).toContain('/admin')
    expect(to.every((p) => p.startsWith('/admin'))).toBe(true)
    expect(labels('admin')).not.toContain('Send Money')
  })

  it('admin: earnings are live; withdrawals (not built) and every unsupported screen are flagged soon', () => {
    const items = navItemsForRole('admin')
    expect(items.filter((i) => !i.soon).map((i) => i.to)).toEqual(['/admin', '/admin/earnings'])
    expect(items.filter((i) => i.soon).map((i) => i.key)).toEqual([
      'admin-commissions', 'admin-commission-settings', 'admin-withdrawals', 'admin-rules', 'admin-kyc', 'admin-disputes', 'admin-routes', 'admin-audit',
    ])
  })

  it('non-admin roles never get an admin entry', () => {
    for (const role of ['customer', 'merchant', 'agent', 'cashier', 'ops', 'support', 'compliance', 'wizard']) expect(navItemsForRole(role).some((i) => i.to.startsWith('/admin'))).toBe(false)
  })

  it('unknown or missing roles fall back to the customer set', () => {
    expect(labels(undefined)).toEqual(labels('customer'))
    expect(labels('wizard')).toEqual(labels('customer'))
  })

  it('customer: exactly the features without a backend are flagged soon', () => {
    const soon = navItemsForRole('customer').filter((i) => i.soon).map((i) => i.key)
    expect(soon).toEqual(['cards', 'loans', 'notifications', 'disputes'])
    expect(navItemsForRole('customer').filter((i) => !i.soon).map((i) => i.key)).toEqual([
      'dashboard', 'transactions', 'statement', 'send', 'withdrawals', 'bills', 'airtime', 'virtual', 'profile', 'kyc', 'settings', 'help',
    ])
  })

  it('every feature key on a nav item exists in the registry, and `soon` follows the flag', () => {
    for (const role of Object.keys(ROLE_HOME)) {
      for (const item of navItemsForRole(role)) {
        if (item.feature) expect(Object.hasOwn(FEATURES, item.feature), `${role}/${item.key}`).toBe(true)
      }
    }
    // Staff roles: the staff notice is itself the unavailable state, so it carries the Soon tag; compliance is live.
    expect(navItemsForRole('ops').every((i) => i.soon)).toBe(true)
    expect(navItemsForRole('compliance').some((i) => i.soon)).toBe(false)
  })

  it('has no notification badge or unread data on any item', () => {
    for (const role of Object.keys(ROLE_HOME)) expect(navItemsForRole(role).some((i) => 'badge' in i)).toBe(false)
  })

  it('every item has a unique key and only wallet roles own a wallet', () => {
    for (const role of Object.keys(ROLE_HOME)) {
      const keys = navItemsForRole(role).map((i) => i.key)
      expect(new Set(keys).size).toBe(keys.length)
    }
    for (const role of ['cashier', 'ops', 'support', 'compliance']) expect(WALLET_ROLES).not.toContain(role)
    expect(WALLET_ROLES).not.toContain('admin')
  })
})

describe('routeMeta', () => {
  it('maps known routes, tolerates a trailing slash, and covers /admin/*', () => {
    expect(titleForPath('/dashboard/transactions')).toBe('Transactions')
    expect(titleForPath('/dashboard/transactions/')).toBe('Transactions')
    expect(titleForPath('/admin/withdrawals')).toBe('Admin')
    expect(titleForPath('/admin/earnings')).toBe('Platform earnings')
    expect(titleForPath('/admin/commissions')).toBe('Commission history')
    expect(titleForPath('/admin/commission-settings')).toBe('Commission settings')
    expect(titleForPath('/nope')).toBeNull()
  })

  it('formats the document title', () => {
    expect(formatTitle('Transactions')).toBe('Transactions | NairaFlow')
    expect(formatTitle(null)).toMatch(/^NairaFlow/)
  })
})

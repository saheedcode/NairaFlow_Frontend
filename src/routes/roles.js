// Role -> landing path. The backend is the real authority; this only decides where the UI sends people.
// The eight roles the API can return on the user object (auth/me/): customer, merchant, agent, admin, ops, compliance,
// support, cashier. The role is read ONLY from that user object, never from a token, a URL or browser storage.

export const ROLE_HOME = {
  customer: '/dashboard',
  merchant: '/dashboard', // same URL as customers
  agent: '/dashboard',
  admin: '/admin',
  compliance: '/compliance',
  ops: '/staff',
  support: '/staff',
  cashier: '/staff',
}

export const ROLE_LABEL = {
  customer: 'Customer',
  merchant: 'Merchant',
  agent: 'Agent',
  admin: 'Admin',
  ops: 'Operations',
  compliance: 'Compliance',
  support: 'Support',
  cashier: 'Cashier',
}

/** Roles with no customer wallet: they never see the customer money screens and are sent to their own home instead. */
export const STAFF_ONLY_ROLES = ['cashier', 'ops', 'support', 'compliance']

/** Roles whose landing is the shared /staff page (their tools are not built yet). */
export const STAFF_ROLES = ['ops', 'support', 'cashier']

export const isKnownRole = (role) => Object.hasOwn(ROLE_HOME, role)

/** Unknown or missing roles land on /dashboard; they get no admin or staff items anywhere. */
export const roleHome = (role) => (isKnownRole(role) ? ROLE_HOME[role] : '/dashboard')

export const roleLabel = (role) => (isKnownRole(role) ? ROLE_LABEL[role] : 'Customer')

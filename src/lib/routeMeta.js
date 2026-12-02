// Default document titles per route. A page can override with usePageTitle() (e.g. a transaction reference).
export const APP_NAME = 'NairaFlow'

const EXACT = {
  '/': 'Bank Smarter, Pay Faster',
  '/login': 'Log in',
  '/signup': 'Create your account',
  '/forgot-password': 'Forgot password',
  '/reset-password': 'Reset password',
  '/dashboard': 'Dashboard',
  '/dashboard/transactions': 'Transactions',
  '/dashboard/send': 'Send money',
  '/dashboard/bills': 'Pay bills',
  '/dashboard/airtime': 'Airtime & data',
  '/dashboard/virtual': 'Fund wallet',
  '/dashboard/stores': 'Stores',
  '/dashboard/cards': 'Cards (coming soon)',
  '/dashboard/business': 'Business tools (coming soon)',
  '/dashboard/kyc': 'Verification',
  '/dashboard/loans': 'Loans (coming soon)',
  '/dashboard/profile': 'Profile',
  '/dashboard/notifications': 'Notifications',
  '/dashboard/disputes': 'My reports',
  '/dashboard/disputes/new': 'Report a problem',
  '/dashboard/settings': 'Settings & security',
  '/dashboard/help': 'Help & support',
  '/staff': 'Staff tools',
  '/compliance': 'Compliance',
  '/admin': 'Admin',
  '/admin/earnings': 'Platform earnings',
  '/admin/commissions': 'Commission history',
  '/admin/commission-settings': 'Commission settings',
}

const PREFIX = [
  ['/admin/', 'Admin'],
  ['/dashboard/disputes/', 'Report'],
  ['/dashboard/transactions/', 'Transaction'], // a page can refine this with usePageTitle(reference)
]

export function titleForPath(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (EXACT[path]) return EXACT[path]
  const hit = PREFIX.find(([p]) => path.startsWith(p))
  return hit ? hit[1] : null
}

export const formatTitle = (title) => (title ? `${title} | ${APP_NAME}` : `${APP_NAME} | Bank Smarter, Pay Faster`)

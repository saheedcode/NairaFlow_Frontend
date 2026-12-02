import { lazy } from 'react'

// One loader per route component. App.jsx renders the lazy versions; the sidebar prefetches the same loaders on hover,
// so the chunk is already cached by the time the user clicks.
export const loaders = {
  Home: () => import('../pages/Home.jsx'),
  Login: () => import('../pages/Login.jsx'),
  Signup: () => import('../pages/Signup.jsx'),
  ForgotPassword: () => import('../pages/ForgotPassword.jsx'),
  ResetPassword: () => import('../pages/ResetPassword.jsx'),
  Dashboard: () => import('../pages/Dashboard.jsx'),
  Transactions: () => import('../pages/Transactions.jsx'),
  SendMoney: () => import('../pages/SendMoney.jsx'),
  Withdrawals: () => import('../pages/Withdrawals.jsx'),
  Statement: () => import('../pages/Statement.jsx'),
  PayBills: () => import('../pages/PayBills.jsx'),
  BuyAirtime: () => import('../pages/BuyAirtime.jsx'),
  VirtualAccounts: () => import('../pages/VirtualAccounts.jsx'),
  Stores: () => import('../pages/Stores.jsx'),
  Kyc: () => import('../pages/Kyc.jsx'),
  Profile: () => import('../pages/Profile.jsx'),
  Notifications: () => import('../pages/Notifications.jsx'),
  Settings: () => import('../pages/Settings.jsx'),
  Disputes: () => import('../pages/Disputes.jsx'),
  DisputeDetail: () => import('../pages/DisputeDetail.jsx'),
  ReportProblem: () => import('../pages/ReportProblem.jsx'),
  Help: () => import('../pages/Help.jsx'),
  ComingSoon: () => import('../pages/ComingSoon.jsx'),
  RolePlaceholder: () => import('../pages/RolePlaceholder.jsx'),
  Staff: () => import('../pages/Staff.jsx'),
  ComplianceBeneficiaries: () => import('../pages/ComplianceBeneficiaries.jsx'),
  AdminHome: () => import('../pages/AdminHome.jsx'),
  AdminEarnings: () => import('../pages/AdminEarnings.jsx'),
  AdminWithdrawals: () => import('../pages/AdminWithdrawals.jsx'),
  AdminCommissions: () => import('../pages/AdminCommissions.jsx'),
  AdminCommissionSettings: () => import('../pages/AdminCommissionSettings.jsx'),
  NotFound: () => import('../pages/NotFound.jsx'),
}

export const pages = Object.fromEntries(Object.entries(loaders).map(([name, load]) => [name, lazy(load)]))

// Path -> loader, for prefetching. Only routes the sidebar links to.
const PATH_LOADERS = {
  '/dashboard': loaders.Dashboard,
  '/dashboard/transactions': loaders.Transactions,
  '/dashboard/send': loaders.Withdrawals,
  '/dashboard/statement': loaders.Statement,
  '/dashboard/withdrawals': loaders.Withdrawals,
  '/dashboard/bills': loaders.PayBills,
  '/dashboard/airtime': loaders.BuyAirtime,
  '/dashboard/virtual': loaders.VirtualAccounts,
  '/dashboard/stores': loaders.Stores,
  '/dashboard/cards': loaders.ComingSoon,
  '/dashboard/business': loaders.ComingSoon,
  '/dashboard/kyc': loaders.Kyc,
  '/dashboard/loans': loaders.ComingSoon,
  '/dashboard/profile': loaders.Profile,
  '/dashboard/notifications': loaders.Notifications,
  '/dashboard/settings': loaders.Settings,
  '/dashboard/disputes': loaders.Disputes,
  '/dashboard/help': loaders.Help,
  '/staff': loaders.Staff,
  '/compliance': loaders.Staff,
  '/compliance/beneficiaries': loaders.ComplianceBeneficiaries,
  '/admin': loaders.AdminHome,
  '/admin/earnings': loaders.AdminEarnings,
  '/admin/earnings/withdrawals': loaders.AdminWithdrawals,
  '/admin/commissions': loaders.AdminCommissions,
  '/admin/commission-settings': loaders.AdminCommissionSettings,
}

const requested = new Set()

/** Start downloading a route's code. Safe to call repeatedly; skipped on Save-Data / 2G connections. */
export function prefetchPath(path) {
  const clean = String(path || '').split(/[?#]/)[0]
  const load = PATH_LOADERS[clean] || (clean.startsWith('/admin/') ? loaders.RolePlaceholder : null)
  if (!load || requested.has(load)) return
  const conn = typeof navigator !== 'undefined' ? navigator.connection : null
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return
  requested.add(load)
  load().catch(() => requested.delete(load)) // a failed prefetch must not block a later real navigation
}

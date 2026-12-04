// Role-aware navigation. Pure data (no JSX) so it is trivial to test and to extend in later parts.
// The backend is the real authority on access: this only decides what the UI shows.
//
// item: { key, label, to, icon (lucide icon name, resolved in DashboardLayout), feature?, soon?, end?, desc? }
//   - `feature` a key of lib/features.js. When that feature is OFF the item is tagged `soon` (the sidebar shows a "Soon" chip)
//               and its route renders the shared ComingSoon page. Flip the flag and the tag disappears.
//   - `soon`    forces the tag for a screen that is not built yet even though the feature is ON.
//   - `end`     exact-match highlighting (used for '/dashboard' and '/admin' so they do not light up for children).
import { isFeatureOn } from '../lib/features.js'

const DASHBOARD = { key: 'dashboard', label: 'Dashboard', to: '/dashboard', icon: 'Home', end: true, feature: 'dashboard' }
const TRANSACTIONS = { key: 'transactions', label: 'Transactions', to: '/dashboard/transactions', icon: 'ArrowLeftRight', feature: 'transactions' }
const SEND = { key: 'send', label: 'Send Money', to: '/dashboard/send', icon: 'Send', feature: 'walletTransfer' }
const WITHDRAWALS = { key: 'withdrawals', label: 'Withdraw to Bank', to: '/dashboard/withdrawals', icon: 'Landmark', feature: 'bankWithdrawals' }
const STATEMENT = { key: 'statement', label: 'Statement', to: '/dashboard/statement', icon: 'FileText', feature: 'statement' }
const BILLS = { key: 'bills', label: 'Pay Bills', to: '/dashboard/bills', icon: 'FileText', feature: 'bills' }
const AIRTIME = { key: 'airtime', label: 'Buy Airtime & Data', to: '/dashboard/airtime', icon: 'Smartphone', feature: 'airtime' }
const VIRTUAL = { key: 'virtual', label: 'Fund Wallet', to: '/dashboard/virtual', icon: 'Landmark', feature: 'funding' }
const CARDS = { key: 'cards', label: 'Cards Management', to: '/dashboard/cards', icon: 'CreditCard', feature: 'cards' }
const BUSINESS = { key: 'business', label: 'Business Tools', to: '/dashboard/business', icon: 'Building2', feature: 'business' }
const LOANS = { key: 'loans', label: 'Loans', to: '/dashboard/loans', icon: 'Banknote', feature: 'loans' }
const NOTIFICATIONS = { key: 'notifications', label: 'Notifications', to: '/dashboard/notifications', icon: 'Bell', feature: 'notifications' }
const DISPUTES = { key: 'disputes', label: 'My Reports', to: '/dashboard/disputes', icon: 'Flag', feature: 'disputes' }
const PROFILE = { key: 'profile', label: 'Profile', to: '/dashboard/profile', icon: 'UserRound' }
const STORES = { key: 'stores', label: 'Stores', to: '/dashboard/stores', icon: 'Store', feature: 'merchant' }
const KYC = { key: 'kyc', label: 'Verification', to: '/dashboard/kyc', icon: 'ShieldCheck', feature: 'kycStatus' }
const SETTINGS = { key: 'settings', label: 'Settings & Security', to: '/dashboard/settings', icon: 'Settings' }
const HELP = { key: 'help', label: 'Help & Support', to: '/dashboard/help', icon: 'CircleHelp' }

const ACCOUNT = { title: 'Account', items: [NOTIFICATIONS, DISPUTES, PROFILE, KYC, SETTINGS, HELP] }

const CUSTOMER_SECTIONS = [
  { title: null, items: [DASHBOARD, TRANSACTIONS, STATEMENT, SEND, WITHDRAWALS, BILLS, AIRTIME, VIRTUAL, CARDS, LOANS] },
  ACCOUNT,
]

// Merchant = customer features + business tools. Both Business entries are Soon until the merchant APIs exist.
const MERCHANT_SECTIONS = [
  { title: null, items: [DASHBOARD, TRANSACTIONS, STATEMENT, SEND, WITHDRAWALS, BILLS, AIRTIME, VIRTUAL, CARDS, LOANS] },
  { title: 'Business', items: [STORES, BUSINESS] },
  ACCOUNT,
]

// Staff roles (ops, support, cashier) have no wallet and no tools yet: one entry to their notice page. Compliance likewise.
const STAFF_SECTIONS = [{ title: null, items: [{ key: 'staff', label: 'Staff tools', to: '/staff', icon: 'Settings', end: true, feature: 'staffTools' }] }]
const COMPLIANCE_SECTIONS = [{ title: null, items: [{ key: 'compliance', label: 'Beneficiary review', to: '/compliance/beneficiaries', icon: 'ShieldCheck', end: true, feature: 'complianceReview' }] }]

// Admin screens. Earnings are live; the withdrawal screens are built in Parts 30-34 (`soon` until then); everything else
// follows its feature flag. `desc` is the one-line blurb the Admin home card shows.
const ADMIN_SECTIONS = [
  { title: 'Overview', items: [{ key: 'admin-home', label: 'Admin home', to: '/admin', icon: 'Home', end: true, feature: 'adminEarnings' }] },
  {
    title: 'Money',
    items: [
      { key: 'admin-earnings', label: 'Platform earnings', to: '/admin/earnings', icon: 'Wallet', feature: 'adminEarnings', desc: 'Settled, available, pending and withdrawn earnings' },
      { key: 'admin-commissions', label: 'Commission history', to: '/admin/commissions', icon: 'ArrowLeftRight', feature: 'adminCommissions', desc: 'Every commission-earning transaction, with export' },
      { key: 'admin-commission-settings', label: 'Commission settings', to: '/admin/commission-settings', icon: 'Percent', feature: 'adminCommissions', desc: 'View and change the platform commission rate' },
      { key: 'admin-withdrawals', label: 'Withdrawals', to: '/admin/earnings/withdrawals', icon: 'Landmark', feature: 'adminEarnings', desc: 'Withdraw available earnings through the backend approval flow' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { key: 'admin-rules', label: 'Rules & limits', to: '/admin/rules', icon: 'Scale', feature: 'adminRules', desc: 'Fees, limits, thresholds and provider switches' },
      { key: 'admin-kyc', label: 'KYC review', to: '/admin/kyc', icon: 'ShieldCheck', feature: 'kycSubmission', desc: 'Review Tier 3 documents' },
      { key: 'admin-disputes', label: 'Disputes', to: '/admin/disputes', icon: 'Users', feature: 'disputes', desc: 'Resolve customer reports' },
      { key: 'admin-routes', label: 'Route health', to: '/admin/routes', icon: 'Activity', feature: 'adminRouteHealth', desc: 'Provider success rates and switches' },
      { key: 'admin-audit', label: 'Audit logs', to: '/admin/audit-logs', icon: 'FileText', feature: 'adminAudit', desc: 'Who changed what, and when' },
    ],
  },
]

const SECTIONS = {
  customer: CUSTOMER_SECTIONS,
  agent: CUSTOMER_SECTIONS, // agent-specific screens are not in the Parts; they get the customer set for now
  merchant: MERCHANT_SECTIONS,
  cashier: STAFF_SECTIONS,
  ops: STAFF_SECTIONS,
  support: STAFF_SECTIONS,
  compliance: COMPLIANCE_SECTIONS,
  admin: ADMIN_SECTIONS,
}

const withSoon = (item) => ({ ...item, soon: item.soon === true || (item.feature ? !isFeatureOn(item.feature) : false) })

/** Sections for a role, with `soon` resolved from the feature flags. Unknown/missing roles get the customer set (no admin or staff items). */
export const navSectionsForRole = (role) =>
  (Object.hasOwn(SECTIONS, role) ? SECTIONS[role] : CUSTOMER_SECTIONS).map((section) => ({ ...section, items: section.items.map(withSoon) }))

/** Flat list of items (handy for tests and for prefetching). */
export const navItemsForRole = (role) => navSectionsForRole(role).flatMap((s) => s.items)

/** Roles that own a wallet (and therefore a balance and KYC tier to show in the shell). */
export const WALLET_ROLES = ['customer', 'merchant', 'agent']

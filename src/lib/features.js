// Feature registry: backend-backed features and frontend mock experiences are independent.
// These mock money flows are enabled for the local demo and do not imply matching backend APIs exist.

export const FEATURES = Object.freeze({
  // Backend-supported routes.
  auth: true,
  dashboard: true,
  wallet: true,
  transactions: true,
  statement: true,
  kycStatus: true,
  bankWithdrawals: true,
  adminEarnings: true,
  complianceReview: true,
  // Frontend-only mock flows. These routes never call a backend or payment provider.
  walletTransfer: true,
  funding: true,
  bills: true,
  airtime: true,
  notifications: false,
  disputes: false,
  profileEdit: false,
  changePassword: false,
  pin: false,
  sessions: false,
  preferences: false,
  kycSubmission: false,
  merchant: false,
  cashier: false,
  cards: false,
  loans: false,
  business: false,
  adminCommissions: false,
  adminRules: false,
  adminAudit: false,
  adminAml: false,
  adminRouteHealth: false,
  adminReconcile: false,
  staffTools: false,
})

/** Title and one-sentence reason shown by ComingSoon for each OFF feature. */
export const FEATURE_INFO = Object.freeze({
  walletTransfer: { title: 'Send to a NairaFlow user', reason: 'Wallet-to-wallet transfers are not available yet. You can withdraw to a bank account instead.' },
  funding: { title: 'Add money', reason: 'Funding your wallet is not available yet. We will enable it as soon as funding accounts are ready.' },
  bills: { title: 'Pay bills', reason: 'Bill payments are not available yet.' },
  airtime: { title: 'Airtime and data', reason: 'Airtime and data purchases are not available yet.' },
  notifications: { title: 'Notifications', reason: 'In-app notifications are not available yet.' },
  disputes: { title: 'Reports', reason: 'Reporting a problem with a transaction is not available yet.' },
  profileEdit: { title: 'Edit profile', reason: 'Editing your profile is not available yet. Your details are shown read-only on the Profile page.' },
  changePassword: { title: 'Change password', reason: 'Changing your password inside the app is not available yet. Use password reset for now.' },
  pin: { title: 'Transaction PIN', reason: 'A transaction PIN is not available yet.' },
  sessions: { title: 'Devices and sessions', reason: 'Managing signed-in devices is not available yet.' },
  preferences: { title: 'Preferences', reason: 'Notification and display preferences are not available yet.' },
  kycSubmission: { title: 'Verify your identity', reason: 'Submitting identity documents is not available yet. Your current tier and limits are shown on the KYC page.' },
  merchant: { title: 'Merchant tools', reason: 'Merchant dashboards and stores are not available yet.' },
  cashier: { title: 'Cashier tools', reason: 'Cashier tools are not available yet.' },
  cards: { title: 'Cards', reason: 'Virtual and physical cards are not available yet.' },
  loans: { title: 'Loans', reason: 'Loans are not available yet.' },
  business: { title: 'Business tools', reason: 'Business tools are not available yet.' },
  adminCommissions: { title: 'Commissions', reason: 'Commission history and settings are not available yet.' },
  adminRules: { title: 'Rules', reason: 'Rule management is not available yet.' },
  adminAudit: { title: 'Audit logs', reason: 'Audit logs are not available yet.' },
  adminAml: { title: 'AML monitoring', reason: 'AML monitoring is not available yet.' },
  adminRouteHealth: { title: 'Route health', reason: 'Payment route health is not available yet.' },
  adminReconcile: { title: 'Reconciliation', reason: 'Reconciliation tools are not available yet.' },
  staffTools: { title: 'Staff tools', reason: 'Tools for operations, support and cashier roles are not available yet.' },
})

/** Unknown keys are OFF (fail closed): a typo can never switch a feature on. */
export const isFeatureOn = (key) => FEATURES[key] === true

// Single source of truth for endpoint paths, relative to <VITE_API_URL>/api/v1/.
// Every entry below is a REAL backend route from docs/FRONTEND-API-ROUTES.md (the contract).
// Access levels: public = no token; bearer = any signed-in user; customer / admin / compliance = bearer plus that role.
// If the backend changes, edit the contract doc first, then this file, then docs/contract-routes.json.
const seg = encodeURIComponent

export const EP = {
  auth: {
    register: 'auth/register/', // POST public
    login: 'auth/login/', // POST public
    google: 'auth/google/', // POST public (10/min)
    refresh: 'auth/refresh/', // POST public, refresh token in the JSON body
    logout: 'auth/logout/', // POST bearer, { refresh } -> 204
    me: 'auth/me/', // GET bearer
    passwordReset: 'auth/password-reset/', // POST public (5/hour), always 202
    passwordResetConfirm: 'auth/password-reset/confirm/', // POST public
  },
  wallet: {
    summary: 'wallet/', // GET bearer
    transactions: 'wallet/transactions/', // GET bearer, page-number pagination
    statement: 'wallet/statement/', // GET bearer, ?date_from&date_to[&export=csv]
  },
  kyc: {
    status: 'kyc/status/', // GET bearer, read-only
  },
  bank: {
    banks: 'bank/banks/', // GET bearer
    beneficiaries: 'bank/beneficiaries/', // GET (customer) / POST (customer, Idempotency-Key)
    beneficiaryReview: (id) => `bank/beneficiaries/${seg(id)}/review/`, // POST compliance
  },
  withdrawals: {
    quote: 'wallet/withdrawals/quote/', // POST bearer
    collection: 'wallet/withdrawals/', // GET bearer (cursor pagination) / POST bearer (Idempotency-Key)
    detail: (id) => `wallet/withdrawals/${seg(id)}/`, // GET bearer
    receipt: (id) => `wallet/withdrawals/${seg(id)}/receipt/`, // GET bearer, JSON (not a PDF)
  },
  adminEarnings: {
    summary: 'admin/earnings/', // GET admin summary
    dashboard: 'admin/earnings/dashboard/', // GET live admin earnings dashboard
    beneficiaries: 'admin/earnings/beneficiaries/', // GET admin / POST admin (Idempotency-Key, step-up)
    withdrawals: 'admin/earnings/withdrawals/', // GET admin (cursor, caller's own) / POST admin (Idempotency-Key, step-up)
    withdrawal: (id) => `admin/earnings/withdrawals/${seg(id)}/`, // GET admin
    approve: (id) => `admin/earnings/withdrawals/${seg(id)}/approve/`, // POST admin (second administrator, step-up)
    reject: (id) => `admin/earnings/withdrawals/${seg(id)}/reject/`, // POST admin (second administrator, step-up, reason)
  },
}

/**
 * Routes the backend does NOT implement (contract: "Frontend paths that are not implemented").
 * NEVER call these. This list exists only for the contract-check script (Part 49) and tests,
 * and must never be imported by src/lib/api modules or by app code.
 * Paths are relative to /api/v1/ unless `outsideApi` is set.
 */
export const UNAVAILABLE = [
  // Account management
  { method: 'POST', path: 'auth/verify-email/' },
  { method: 'POST', path: 'auth/resend-verification/' },
  { method: 'PATCH', path: 'auth/me/' }, // profile update
  { method: 'POST', path: 'auth/change-password/' },
  { method: 'GET', path: 'auth/sessions/' },
  { method: 'GET', path: 'auth/preferences/' },
  { method: 'GET', path: 'auth/pin/' },
  // Wallet funding and wallet-to-wallet transfers
  { method: 'GET', path: 'wallet/funding-account/' },
  { method: 'GET', path: 'wallet/funding/' },
  { method: 'POST', path: 'recipients/resolve/' },
  { method: 'POST', path: 'wallet/transfers/quote/' },
  { method: 'POST', path: 'wallet/transfers/' },
  { method: 'GET', path: 'transfers/' },
  // General transaction list/detail outside wallet/transactions/
  { method: 'GET', path: 'transactions/' },
  // Bank resolution / health separate from beneficiary provisioning
  { method: 'POST', path: 'banks/resolve/' },
  { method: 'GET', path: 'banks/health/' },
  { method: 'POST', path: 'bank/resolve/' },
  { method: 'GET', path: 'bank/health/' },
  // Bills, airtime, data, media, notifications, disputes
  { method: 'GET', path: 'bills/categories/' },
  { method: 'POST', path: 'bills/pay/' },
  { method: 'GET', path: 'airtime/catalog/' },
  { method: 'POST', path: 'airtime/purchase/' },
  { method: 'POST', path: 'media/sign/' },
  { method: 'GET', path: 'notifications/' },
  { method: 'GET', path: 'disputes/' },
  // Merchant and cashier
  { method: 'GET', path: 'merchant/summary/' },
  { method: 'GET', path: 'merchant/stores/' },
  // KYC submission / review
  { method: 'POST', path: 'kyc/selfie/' },
  { method: 'POST', path: 'kyc/identity/' },
  { method: 'POST', path: 'kyc/documents/' },
  // Admin operations that do not exist
  { method: 'GET', path: 'admin/earnings/summary/' }, // the summary is admin/earnings/
  { method: 'GET', path: 'admin/earnings/series/' },
  { method: 'GET', path: 'admin/earnings/commissions/' },
  { method: 'GET', path: 'admin/withdrawals/' },
  { method: 'GET', path: 'admin/beneficiaries/' },
  { method: 'POST', path: 'admin/reconcile/' },
  { method: 'GET', path: 'admin/audit-logs/' },
  { method: 'GET', path: 'admin/rules/' },
  { method: 'GET', path: 'admin/aml/' },
  { method: 'GET', path: 'admin/route-health/' },
  // Server-to-server and staff-only documentation routes
  { method: 'POST', path: 'webhooks/paystack/' }, // Paystack calls this, never the browser
  { method: 'GET', path: 'api/schema/', outsideApi: true },
  { method: 'GET', path: 'api/docs/', outsideApi: true },
]

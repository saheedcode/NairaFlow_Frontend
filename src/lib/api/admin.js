import { get, post } from './client.js'
import { EP } from './endpoints.js'
import { notAvailable } from './unavailable.js'

// Real admin routes (role: admin). Page code is rebuilt on these in Parts 30-34.

/** GET admin/earnings/ -> { settled_kobo, available_kobo, pending_kobo, withdrawn_kobo, in_flight_kobo } */
export const earningsSummary = (opts) => get(EP.adminEarnings.summary, opts)
export const earningsDashboard = (opts) => get(EP.adminEarnings.dashboard, opts)

export const listBeneficiaries = (params, opts) => get(EP.adminEarnings.beneficiaries, { ...opts, params })
/** @param {{ bank_code: string, account_number: string, step_up_password: string }} body  pass `opts.idempotencyKey` */
export const addBeneficiary = (body, opts) => post(EP.adminEarnings.beneficiaries, body, opts)

/** Cursor-paginated; only the caller's own withdrawals. */
export const listWithdrawals = (params, opts) => get(EP.adminEarnings.withdrawals, { ...opts, params })
export const getWithdrawal = (id, opts) => get(EP.adminEarnings.withdrawal(id), opts)
/** @param {{ beneficiary_id: number, amount_kobo: number, step_up_password: string }} body  pass `opts.idempotencyKey` */
export const createWithdrawal = (body, opts) => post(EP.adminEarnings.withdrawals, body, opts)
/** @param {{ step_up_password: string }} body  must be a SECOND administrator */
export const approveWithdrawal = (id, body, opts) => post(EP.adminEarnings.approve(id), body, opts)
/** @param {{ step_up_password: string, reason: string }} body  must be a SECOND administrator */
export const rejectWithdrawal = (id, body, opts) => post(EP.adminEarnings.reject(id), body, opts)

// Not implemented by the backend. Callers are removed in Part 35.
export const earningsSeries = notAvailable('Earnings chart')
export const listCommissions = notAvailable('Commission history')
export const removeBeneficiary = notAvailable('Removing admin beneficiaries')
export const verifyWithdrawal = notAvailable('Withdrawal verification')
export const runReconciliation = notAvailable('Reconciliation')
export const listAuditLogs = notAvailable('Audit logs')
export const listRules = notAvailable('Rules')
export const updateRule = notAvailable('Rules')

import { get, post } from './client.js'
import { EP } from './endpoints.js'
import { notAvailable } from './unavailable.js'

/** @returns {Promise<Array<{ code: string, name: string }>>} */
export const listBanks = (opts) => get(EP.bank.banks, opts)

/** Customer's bank beneficiaries. */
export const listBeneficiaries = (opts) => get(EP.bank.beneficiaries, opts)
/**
 * POST { bank_code, account_number } -> 201/202 { state, beneficiary, resolved_account_name }.
 * The server resolves the account as part of this request; there is no separate resolve endpoint.
 */
export const saveBeneficiary = (body, opts) => post(EP.bank.beneficiaries, body, opts)
export const reviewBeneficiary = (id, body, opts) => post(EP.bank.beneficiaryReview(id), body, opts)

// Not implemented by the backend. Callers are removed in Parts 21-29.
export const resolveAccount = notAvailable('Account lookup')
export const bankHealth = notAvailable('Bank route health')
export const quoteBankTransfer = notAvailable('Bank transfer quotes')
export const createBankTransfer = notAvailable('Bank transfers')
export const deleteBeneficiary = notAvailable('Removing saved accounts')

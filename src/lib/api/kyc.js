import { get } from './client.js'
import { EP } from './endpoints.js'
import { notAvailable } from './unavailable.js'

/**
 * GET kyc/status/ -> { tier, tier_name, status, verification, limits, daily_outflow, remaining_daily_limit, next_tier|null }.
 * Money values are { kobo, naira }. Read-only: there is no KYC submission.
 */
export const getKycStatus = (opts) => get(EP.kyc.status, opts)

// KYC submission does not exist on the backend. Callers are removed in Part 38.
export const submitSelfie = notAvailable('KYC submission')
export const submitIdentity = notAvailable('KYC submission')
export const verifyIdentityOtp = notAvailable('KYC submission')
export const submitDocuments = notAvailable('KYC submission')
export const submitBusiness = notAvailable('KYC submission')

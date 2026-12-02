// KYC shapes. Section A was not available, so field names are tolerant guesses and ALL of them live in this file.
// The UI shows what the backend says (tier, status, limits); the only rules here are input-shape checks
// (11 digits, file type/size) that the backend re-validates.
import { normalizeKyc, koboOrNull } from '../dashboard/adapters.js'

export const TIER_STEPS = { 1: 'tier-1', 2: 'tier-2', 3: 'tier-3' }
export const stepPath = (step) => `/dashboard/kyc/${step}`
/** Static, non-numeric copy only: limits are never hardcoded, they come from the backend. */
export const TIER_INFO = {
  1: { title: 'Verify your phone and photo', short: 'Phone and selfie', unlocks: 'Send, receive and pay bills with starter limits.', needs: ['Confirm your name and phone number', 'Take a clear selfie'] },
  2: { title: 'Verify your identity', short: 'BVN or NIN', unlocks: 'Higher daily limits and a higher wallet balance.', needs: ['Your 11-digit BVN or NIN', 'Your consent to verify it'] },
  3: { title: 'Verify your address and ID', short: 'Address and ID', unlocks: 'The highest limits we offer.', needs: ['Your home address', 'Proof of address (utility bill or bank statement)', 'A government-issued ID'] },
}
const SUBMISSION_KEY = { 1: 'selfie', 2: 'identity', 3: 'documents' }

const PENDING = /^(pending|under_review|in_review|review|reviewing|submitted|processing)$/i
const REJECTED = /^(rejected|declined|failed|denied)$/i
const APPROVED = /^(approved|verified|complete|completed|successful|success)$/i

export const isPendingStatus = (s) => PENDING.test(String(s || ''))
export const isRejectedStatus = (s) => REJECTED.test(String(s || ''))
export const isApprovedStatus = (s) => APPROVED.test(String(s || ''))

function submissionOf(raw, tier) {
  const bySub = raw.submissions?.[SUBMISSION_KEY[tier]]
  const byTier = Array.isArray(raw.tiers) ? raw.tiers.find((t) => Number(t?.tier) === tier) : null
  const src = bySub && typeof bySub === 'object' ? bySub : byTier && typeof byTier === 'object' ? byTier : null
  if (!src) return null
  return {
    status: src.status ? String(src.status) : '',
    submittedAt: src.submitted_at || src.created_at || null,
    reviewedAt: src.reviewed_at || null,
    reason: src.rejection_reason || src.reason || '',
  }
}

/**
 * Hub model from kyc/status/. `tiers[i].state`: complete | review | rejected | current | locked.
 * `next` is the step the user should do now (or null when nothing is left / a review is pending).
 */
export function normalizeKycHub(raw, rawWallet) {
  const base = normalizeKyc(raw, rawWallet)
  if (!base || base.tier === null) return null
  const tiers = [1, 2, 3].map((n) => {
    const sub = submissionOf(raw, n)
    const tierRow = Array.isArray(raw.tiers) ? raw.tiers.find((t) => Number(t?.tier) === n) : null
    const lim = tierRow?.limits && typeof tierRow.limits === 'object' ? tierRow.limits : tierRow || {}
    let state = 'locked'
    if (n <= base.tier) state = 'complete'
    else if (sub && isRejectedStatus(sub.status)) state = 'rejected'
    else if (sub && isPendingStatus(sub.status)) state = 'review'
    else if (n === base.tier + 1) state = 'current'
    return {
      tier: n,
      state,
      step: TIER_STEPS[n],
      submission: sub,
      dailyLimitKobo: koboOrNull(lim.daily_limit_kobo),
      maxBalanceKobo: koboOrNull(lim.max_balance_kobo),
      perTransactionKobo: koboOrNull(lim.per_transaction_limit_kobo),
    }
  })
  const next = tiers.find((t) => t.state === 'current' || t.state === 'rejected') || null
  const underReview = tiers.find((t) => t.state === 'review') || null
  const business = raw.submissions?.business && typeof raw.submissions.business === 'object' ? raw.submissions.business : null
  return {
    ...base,
    tiers,
    next: next && !underReview ? { tier: next.tier, step: next.step, rejected: next.state === 'rejected' } : null,
    underReview,
    business: business ? { status: String(business.status || ''), submittedAt: business.submitted_at || null, reason: business.rejection_reason || '' } : null,
  }
}

/** Which tier a step belongs to, for the page heading and guards. */
export const tierOfStep = (step) => ({ 'tier-1': 1, 'tier-2': 2, 'tier-3': 3 })[step] || null

// ---------- Tier 2 input ----------
/** Digits only, max 11. */
export const digitsOnly = (s) => String(s || '').replace(/\D/g, '').slice(0, 11)

/** 11 digits, nothing else (no checksum: the backend/provider decides if it is real). Returns an error string or ''. */
export function idNumberError(type, value) {
  const label = type === 'nin' ? 'NIN' : 'BVN'
  if (!value) return `Enter your ${label}.`
  if (!/^\d{11}$/.test(value)) return `Your ${label} must be exactly 11 digits.`
  return ''
}

/** Mask all but the last 2 digits, for any place an id number must be echoed (it normally never is). */
export const maskId = (v) => (v && v.length > 2 ? '•'.repeat(v.length - 2) + v.slice(-2) : '••')

export const otpError = (v) => (/^\d{4,8}$/.test(String(v || '')) ? '' : 'Enter the code we sent (4 to 8 digits).')

/** Outcome of kyc/identity/ and kyc/identity/verify-otp/. */
export function identityOutcome(data) {
  const s = String(data?.status || '').toLowerCase()
  if (data?.otp_required || s === 'otp_required' || s === 'otp_sent') return { kind: 'otp', otpReference: data?.otp_reference || data?.reference || null, hint: data?.message || data?.destination || '' }
  if (/mismatch/.test(s)) return { kind: 'mismatch' }
  if (isApprovedStatus(s)) return { kind: 'verified' }
  if (isRejectedStatus(s)) return { kind: 'rejected', reason: data?.reason || '' }
  if (isPendingStatus(s)) return { kind: 'pending' }
  return { kind: 'pending' } // unknown status: never claim success
}

// ---------- Tier 3 ----------
export const ID_DOCUMENT_TYPES = [
  { value: 'national_id', label: 'National ID card' },
  { value: 'drivers_license', label: "Driver's licence" },
  { value: 'international_passport', label: 'International passport' },
  { value: 'voters_card', label: "Voter's card" },
]
export const PROOF_OF_ADDRESS_HINT = 'A utility bill or bank statement from the last 3 months.'

/** @returns {Record<string,string>} field -> message (empty object = valid) */
export function addressErrors(a) {
  const e = {}
  if (!a.street.trim()) e.street = 'Enter your street address.'
  else if (a.street.trim().length < 5) e.street = 'Enter your full street address.'
  if (!a.city.trim()) e.city = 'Enter your city or town.'
  if (!a.state.trim()) e.state = 'Enter your state.'
  return e
}

// ---------- Corporate / merchant ----------
export function businessErrors(v) {
  const e = {}
  if (!v.businessName.trim()) e.businessName = 'Enter your registered business name.'
  if (!/^(RC|BN|IT)?\s?-?\d{5,9}$/i.test(v.cacNumber.trim())) e.cacNumber = 'Enter a valid CAC number (for example RC123456).'
  if (!/^[\d-]{8,15}$/.test(v.tin.trim())) e.tin = 'Enter your Tax Identification Number.'
  if (!v.directorName.trim()) e.directorName = "Enter the director's full name."
  const idErr = idNumberError(v.directorIdType, v.directorIdNumber)
  if (idErr) e.directorIdNumber = idErr
  return e
}

export const reviewLabel = (status) => (isApprovedStatus(status) ? 'Approved' : isRejectedStatus(status) ? 'Rejected' : isPendingStatus(status) ? 'Under review' : 'Not submitted')

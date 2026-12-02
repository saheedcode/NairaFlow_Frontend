// Friendly, user-facing messages for every error code the client knows about.
// Duck-typed on purpose (no import of ApiError) so errors.js can import this file without a cycle.
import { formatNaira } from './money.js'

const formatKobo = (kobo) => {
  const n = Number(kobo)
  return Number.isInteger(n) && n >= 0 ? formatNaira(n) : null
}

const GENERIC = 'Something went wrong on our side. Please try again in a moment.'

/** code -> string | (err) => string */
export const MESSAGES = {
  insufficient_funds: "You don't have enough balance for this transaction. Fund your wallet and try again.",
  daily_limit_exceeded: (err) => {
    const left = formatKobo(err.extra?.remaining_kobo ?? err.extra?.remaining)
    return left
      ? `You have reached your daily limit. You can still transact up to ${left} today.`
      : 'You have reached your daily transaction limit for your account tier.'
  },
  max_balance_exceeded: 'This would take your wallet above the maximum balance allowed for your account tier.',
  per_transaction_limit_exceeded: 'This amount is above the single-transaction limit for your account tier.',
  recipient_not_found: "We couldn't find that recipient. Check the details and try again.",
  cannot_send_to_self: "You can't send money to yourself.",
  wallet_frozen: 'Your wallet is currently frozen, so this action is unavailable. Please contact support.',
  // Disputes (Part 15). Exact code names are confirmed against Section A in the contract check (Part 20).
  duplicate_dispute: 'A report is already open for this transaction. You can follow it under My reports.',
  dispute_already_open: 'A report is already open for this transaction. You can follow it under My reports.',
  quote_expired: 'This quote has expired. Review the updated amounts and confirm again.',
  rate_limited: (err) =>
    err.retryAfter ? `Too many attempts. Please wait ${err.retryAfter} second${err.retryAfter === 1 ? '' : 's'} and try again.` : 'Too many attempts. Please wait a moment and try again.',
  provider_unavailable: 'This service is temporarily unavailable. Please try again in a few minutes.',
  // Idempotency (exact code names are confirmed against Section A in the contract check, Part 20)
  request_in_progress: 'Your previous request is still being processed. Please wait a moment.',
  idempotency_key_reused: 'This request conflicts with an earlier one. Please review the details and start again.',
  idempotency_conflict: 'This request conflicts with an earlier one. Please review the details and start again.',
  idempotency_key_required: 'We could not safely submit this request. Please refresh the page and try again.',
  validation_error: 'Please check the highlighted fields and try again.',
  unauthorized: 'Your session has expired. Please sign in again.',
  // DRF / SimpleJWT codes that arrive in `code` on 401s
  token_not_valid: 'Your session has expired. Please sign in again.',
  not_authenticated: 'Your session has expired. Please sign in again.',
  authentication_failed: 'Your session has expired. Please sign in again.',
  throttled: (err) => MESSAGES.rate_limited(err),
  forbidden: "You don't have permission to do this.",
  not_found: "We couldn't find what you were looking for.",
  conflict: 'This conflicts with something that already exists or is still in progress. Review it and try again.',
  server_error: 'Something went wrong on our side. Please try again in a moment.',
  invalid_response: 'We received an unexpected response from the server. Please try again.',
  config_error: 'This app is not configured correctly. Please contact support.',
  network_error: "We couldn't reach NairaFlow. Check your internet connection and try again.",
  timeout: 'This is taking longer than expected. Please check your connection.',
  offline: "You're offline. Reconnect to the internet to do this; nothing was sent.",
  not_implemented: "This feature isn't connected yet.",
  // Auth (codes assumed pending Section A; unknown 4xx codes still fall back to the backend's own message)
  invalid_credentials: 'Incorrect email or password.',
  email_not_verified: 'Please verify your email address before signing in. Check your inbox for the link.',
  account_locked: 'Your account is temporarily locked after too many attempts. Please try again later.',
  account_disabled: 'This account has been disabled. Please contact support.',
  token_expired: 'This link has expired. Request a new one.',
  invalid_token: 'This link is invalid or has already been used.',
  // KYC (codes assumed pending Section A)
  kyc_mismatch: "The details you entered don't match the name on your account. Check them and try again.",
  kyc_attempts_exceeded: 'You have used all verification attempts for now. Please contact support to continue.',
  kyc_already_verified: 'This step is already complete.',
  kyc_in_review: 'Your documents are already being reviewed. We will notify you when there is a decision.',
  invalid_otp: 'That code is incorrect or has expired. Check it and try again.',
  upload_failed: "We couldn't upload that file. Check your connection and try again.",
  google_token_invalid: "We couldn't verify your Google sign-in. Please try again.",
  google_account_conflict: 'This email is already linked to a different Google account.',
}

const UNAVAILABLE = 'NairaFlow is temporarily unavailable. Please try again in a few minutes.'
const STATUS_CODES = { 400: 'validation_error', 401: 'unauthorized', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 429: 'rate_limited' }
const DRF_STOCK = /^(not found|authentication credentials were not provided|you do not have permission|given token not valid|invalid token|method .* not allowed|request was throttled|invalid page|bad request)/i

const UNKNOWN_OUTCOME = 'We could not confirm whether this went through. We are checking now; please do not retry yet.'

/**
 * Message safe to show to a user.
 * - 5xx never exposes server text (generic message + request id).
 * - Write requests with an unknown outcome say "confirming", never "failed".
 */
export function getErrorMessage(err) {
  if (!err || typeof err !== 'object') return GENERIC
  if (err.isUnknownOutcome) return UNKNOWN_OUTCOME
  if (err.status >= 500) {
    // 5xx never shows server text. 503 is a maintenance/cold-start style outage, not "our bug".
    const base = err.code === 'provider_unavailable' ? MESSAGES.provider_unavailable : err.status === 503 ? UNAVAILABLE : GENERIC
    return err.requestId ? `${base} (Ref: ${err.requestId})` : base
  }
  const entry = MESSAGES[err.code]
  if (entry) return typeof entry === 'function' ? entry(err) : entry
  // Unknown 4xx code: the backend's own message is meant for users, unless it is DRF's stock wording
  // ("Not found.", "Authentication credentials were not provided."), where our status copy reads better.
  if (err.serverMessage && !DRF_STOCK.test(err.serverMessage)) return err.serverMessage
  const byStatus = MESSAGES[STATUS_CODES[err.status]]
  if (byStatus) return typeof byStatus === 'function' ? byStatus(err) : byStatus
  return GENERIC
}

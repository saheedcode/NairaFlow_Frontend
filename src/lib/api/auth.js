import { get, post, pickTokens, clearSession, clearEtagCache } from './client.js'
import { tokenStore } from './tokenStore.js'
import { EP } from './endpoints.js'
import { notAvailable } from './unavailable.js'
import { ApiError } from './errors.js'

/**
 * @typedef {{ id: string|number, email: string, phone?: string, full_name?: string, role: string }} User
 * @typedef {{ access: string, refresh: string, user?: User }} AuthResponse
 */

/** Store BOTH tokens from { access, refresh } (login, register, google). Rotation keeps them in memory only. */
function storeTokens(data) {
  const tokens = pickTokens(data)
  if (tokens) {
    clearEtagCache() // never serve a previous user's cached GETs
    tokenStore.set(tokens)
  }
  return data
}

/**
 * POST auth/login/ {email, password} -> {access, refresh}. Both tokens are stored in memory; the caller then loads auth/me/.
 * A 2xx without both tokens is an invalid response, never a half-signed-in state.
 * @param {{ email: string, password: string }} body
 */
export const login = ({ email, password }) =>
  post(EP.auth.login, { email, password }, { auth: false }).then((data) => {
    if (!pickTokens(data)) throw new ApiError({ status: 0, code: 'invalid_response', serverMessage: 'Login response had no tokens' })
    return storeTokens(data)
  })

/**
 * POST auth/register/ -> 201 {user, access, refresh}. Registration always creates a customer; there is no account type,
 * no email verification and no check-email step: both tokens are stored and the user is signed in.
 * @param {{ full_name: string, email: string, phone: string, password: string, password_confirm: string }} body
 * @returns {Promise<AuthResponse>}
 */
export const register = ({ full_name, email, phone, password, password_confirm }) =>
  post(EP.auth.register, { email, phone, full_name, password, password_confirm }, { auth: false }).then((data) => {
    if (!pickTokens(data)) throw new ApiError({ status: 0, code: 'invalid_response', serverMessage: 'Registration response had no tokens' })
    return storeTokens(data)
  })

/**
 * POST auth/google/ {id_token} -> {user, access, refresh}. Both tokens are stored in memory; the response carries the user,
 * so auth/me/ is not needed. A 2xx without both tokens is an invalid response, never a half-signed-in state.
 * Errors: 409 (email already linked to a different Google account), 400/401 (token rejected), 429 (10/min).
 * @param {string} idToken Google Identity Services credential  @returns {Promise<AuthResponse>}
 */
export const googleLogin = (idToken) =>
  post(EP.auth.google, { id_token: idToken }, { auth: false }).then((data) => {
    if (!pickTokens(data)) throw new ApiError({ status: 0, code: 'invalid_response', serverMessage: 'Google sign-in response had no tokens' })
    return storeTokens(data)
  })

/**
 * Blacklists the refresh token on the server (204), then ALWAYS clears the local session, even if the call fails.
 * Never triggers a refresh: refreshing would rotate the very token being revoked.
 */
export async function logout() {
  const refresh = tokenStore.getRefresh()
  try {
    if (refresh) await post(EP.auth.logout, { refresh }, { refreshOn401: false })
  } catch {
    // Nothing to recover: the local session is cleared below either way.
  } finally {
    clearSession()
  }
}

/** @returns {Promise<User>} */
export const me = (opts) => get(EP.auth.me, opts)

/**
 * POST auth/password-reset/ { email }. Public (no token), throttled to 5/hour, answers 202 whether or not the account exists.
 * Callers must not treat any non-network, non-429 answer as "no such account" (see pages/ForgotPassword.jsx).
 * @param {string} email
 */
export const forgotPassword = (email) => post(EP.auth.passwordReset, { email }, { auth: false })
/**
 * POST auth/password-reset/confirm/ (public). The link is single-use and expires after one hour; the backend blacklists the
 * account's refresh tokens. Never log this body: it carries the reset token and the new password.
 * @param {{ uid: string, token: string, password: string, password_confirm: string }} body
 */
export const resetPassword = (body) =>
  post(EP.auth.passwordResetConfirm, body, { auth: false }).then((data) => {
    if (!pickTokens(data)) throw new ApiError({ status: 0, code: 'invalid_response', serverMessage: 'Password reset response had no session tokens' })
    return storeTokens(data)
  })

// ---- Not implemented by the backend (contract: account-management mutations). Callers are removed in Parts 9 and 38. ----
export const updateProfile = notAvailable('Profile editing')
export const changePassword = notAvailable('Change password')
export const listSessions = notAvailable('Signed-in devices')
export const revokeSession = notAvailable('Signed-in devices')
export const logoutOtherSessions = notAvailable('Signed-in devices')
export const getPreferences = notAvailable('Preferences')
export const updatePreferences = notAvailable('Preferences')
export const getPinStatus = notAvailable('Transaction PIN')
export const setPin = notAvailable('Transaction PIN')

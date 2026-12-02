import { env } from '../env.js'
import { ApiError, isUnknownOutcomeFor, parseErrorBody, parseRetryAfter, retryAfterFromText } from './errors.js'
import { tokenStore } from './tokenStore.js'
import { noteResponseStatus } from './serviceStatus.js'

const cfg = {
  baseUrl: env.apiBase,
  timeoutMs: 15_000,
  uploadTimeoutMs: 60_000,
  maxGetRetries: 2,
  retryBaseMs: 400,
  refreshPath: 'auth/refresh/',
  getCurrentPath: () => (typeof window === 'undefined' ? '/' : window.location.pathname + window.location.search),
}

/** Override client settings (tests, or Part 4 wiring). Unknown keys are ignored. */
export function configureClient(partial = {}) {
  for (const k of Object.keys(partial)) if (k in cfg) cfg[k] = partial[k]
}

// ---------- session expiry ----------
export const buildLoginUrl = (next) => (next && next !== '/' ? `/login?next=${encodeURIComponent(next)}` : '/login')

let sessionExpiredHandler = ({ next }) => {
  if (typeof window === 'undefined') return
  if (window.location.pathname.startsWith('/login')) return
  window.location.assign(buildLoginUrl(next))
}
/** Part 4 replaces the default hard redirect with a router-aware handler (and the "session expired" modal). */
export function setSessionExpiredHandler(fn) {
  sessionExpiredHandler = fn
}

// ---------- ETag cache (in memory, cleared with the session) ----------
const etagCache = new Map()
const ETAG_MAX = 100
export const clearEtagCache = () => etagCache.clear()

export function clearSession() {
  tokenStore.clear()
  clearEtagCache()
}

// ---------- helpers ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const newRequestId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'req-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

function buildUrl(path, params) {
  // Invalid VITE_API_URL (see lib/env.js): refuse to send anything rather than guess a base.
  if (!cfg.baseUrl && !/^https?:\/\//.test(path)) {
    throw new ApiError({ status: 0, code: 'config_error', serverMessage: 'The app is not configured with an API address.' })
  }
  const url = /^https?:\/\//.test(path) ? path : `${cfg.baseUrl}/${String(path).replace(/^\/+/, '')}`
  if (!params) return url
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue
    qs.append(k, String(v))
  }
  const s = qs.toString()
  return s ? `${url}${url.includes('?') ? '&' : '?'}${s}` : url
}

/** Contract: login/register/google/refresh answer { access, refresh }. Returns null unless BOTH are non-empty strings. */
function pickTokens(data) {
  const access = data?.access
  const refresh = data?.refresh
  return typeof access === 'string' && access && typeof refresh === 'string' && refresh ? { access, refresh } : null
}

async function readBody(res) {
  if (res.status === 204 || res.status === 304) return null
  const text = await res.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null // HTML/plain error pages are never surfaced to users
  }
}

/**
 * One network attempt with timeout. Resolves { res, data } or throws ApiError (network_error | timeout).
 * A caller-initiated abort rethrows the AbortError untouched.
 */
async function fetchOnce({ url, method, headers, body, timeout, signal, requestId, as = 'json', unknownOutcome = method !== 'GET' }) {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeout)
  const onAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  try {
    const res = await fetch(url, { method, headers, body, signal: controller.signal })
    noteResponseStatus(res.status, url) // feeds the global "service unavailable" banner
    // Successful downloads are returned untouched as a Blob (no sniffing, no re-encoding); error bodies are always JSON.
    const data = as === 'blob' && res.ok ? await res.blob() : await readBody(res)
    return { res, data }
  } catch (err) {
    if (timedOut) throw new ApiError({ status: 0, code: 'timeout', requestId, isUnknownOutcome: unknownOutcome })
    if (signal?.aborted) throw err
    throw new ApiError({ status: 0, code: 'network_error', requestId, isUnknownOutcome: unknownOutcome })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

function errorFromResponse(res, data, requestId, method) {
  const { code, serverMessage, fields, extra } = parseErrorBody(data, res.status)
  return new ApiError({
    status: res.status,
    code,
    serverMessage,
    fields,
    extra,
    requestId: res.headers.get('x-request-id') || data?.request_id || data?.error?.request_id || requestId,
    retryAfter: parseRetryAfter(res.headers.get('retry-after')) ?? (res.status === 429 ? retryAfterFromText(serverMessage) : null),
    // A gateway error on a write may still have been processed upstream: treat as unknown, not failed.
    isUnknownOutcome: isUnknownOutcomeFor({ method, status: res.status }),
  })
}

// ---------- single-flight refresh with rotation ----------
let refreshing = null

async function runRefresh(silent) {
  const refresh = tokenStore.getRefresh()
  // No refresh token in memory (cold load, or already signed out): there is no session. Nothing is sent.
  if (!refresh) return endSession(silent)

  const requestId = newRequestId()
  // A transient failure (offline/timeout) propagates as ApiError: do NOT log the user out on a network blip.
  const { res, data } = await fetchOnce({
    url: buildUrl(cfg.refreshPath),
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Request-ID': requestId },
    body: JSON.stringify({ refresh }),
    timeout: cfg.timeoutMs,
    requestId,
    unknownOutcome: false,
  })
  if (res.ok) {
    const next = pickTokens(data)
    if (next) {
      tokenStore.set(next) // atomic: the rotated refresh token replaces the old one immediately
      return true
    }
    return endSession(silent) // 2xx without both tokens: the session cannot continue
  }
  // 400/401 = the refresh token is invalid, expired or already used: definitive logout.
  if (res.status === 400 || res.status === 401) return endSession(silent)
  // 5xx, 429 and anything else: keep the session so the user can retry.
  throw errorFromResponse(res, data, requestId, 'GET')
}

function endSession(silent) {
  clearSession()
  if (!silent) sessionExpiredHandler({ next: cfg.getCurrentPath() })
  return false
}

/**
 * Exchange the in-memory refresh token for a rotated pair. Concurrent callers share ONE request.
 * Resolves true (new tokens stored) / false (definitive: no session). Rejects with ApiError on transient failures.
 * `silent: true` (app bootstrap) skips the session-expired handler.
 */
export function refreshSession({ silent = false } = {}) {
  if (!refreshing) {
    refreshing = runRefresh(silent).finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

// ---------- main request ----------
const RETRYABLE_STATUS = new Set([502, 503, 504])
const isRetryable = (e) => e instanceof ApiError && (e.code === 'network_error' || e.code === 'timeout' || RETRYABLE_STATUS.has(e.status))

/**
 * @param {string} path  relative to the API base, e.g. 'wallet/'
 * @param {object} [opts]
 * @param {'GET'|'POST'|'PUT'|'PATCH'|'DELETE'} [opts.method]
 * @param {object} [opts.params]       query string (null/undefined/'' skipped)
 * @param {any} [opts.body]            object (JSON) or FormData
 * @param {number} [opts.timeout]      ms; default 15s (60s for FormData)
 * @param {string} [opts.idempotencyKey]  sent as Idempotency-Key
 * @param {AbortSignal} [opts.signal]
 * @param {boolean} [opts.auth=true]   attach Bearer token and attempt refresh on 401
 * @param {boolean} [opts.refreshOn401=true]  set false for calls that must never trigger a refresh (logout)
 * @param {number} [opts.retries]      GET only; default 2
 * @param {boolean} [opts.etag=true]   GET only
 * @param {'json'|'blob'} [opts.as]    response type; 'blob' resolves the raw Blob on success (downloads). Implies no ETag cache.
 * @param {string} [opts.accept]       Accept header (default application/json)
 * @param {boolean} [opts.withMeta]    resolve { data, status, headers, replayed, requestId } instead of data
 */
export async function request(path, opts = {}) {
  const {
    method = 'GET',
    params,
    body,
    timeout,
    idempotencyKey,
    signal,
    auth = true,
    refreshOn401 = true,
    withMeta = false,
    etag = true,
    as = 'json',
    accept = 'application/json',
  } = opts
  const isGet = method === 'GET'
  // Offline writes are refused up front. `navigator.onLine === false` is reliable (true can be a false positive),
  // and nothing was sent, so this is a definite "did not happen", never an unknown outcome.
  if (!isGet && typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError({ status: 0, code: 'offline', isUnknownOutcome: false })
  }
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData
  const requestId = newRequestId()
  const url = buildUrl(path, params)
  const maxRetries = isGet ? (opts.retries ?? cfg.maxGetRetries) : 0
  const effectiveTimeout = timeout ?? (isForm ? cfg.uploadTimeoutMs : cfg.timeoutMs)
  const cacheKey = isGet && etag && as === 'json' ? url : null

  let sentToken = null // the access token used by the latest attempt
  const buildHeaders = () => {
    const h = { Accept: accept, 'X-Request-ID': requestId }
    if (body !== undefined && !isForm) h['Content-Type'] = 'application/json'
    if (idempotencyKey) h['Idempotency-Key'] = idempotencyKey
    const token = tokenStore.getAccess()
    sentToken = auth ? token : null
    if (auth && token) h.Authorization = `Bearer ${token}`
    const cached = cacheKey && etagCache.get(cacheKey)
    if (cached) h['If-None-Match'] = cached.etag
    return h
  }
  const payload = body === undefined ? undefined : isForm ? body : JSON.stringify(body)
  const attempt = () => fetchOnce({ url, method, headers: buildHeaders(), body: payload, timeout: effectiveTimeout, signal, requestId, as })

  async function send() {
    let { res, data } = await attempt()
    if (res.status === 401 && auth && refreshOn401) {
      // If another request already rotated the tokens while this one was in flight, just retry with the new access token.
      const alreadyRotated = Boolean(tokenStore.getAccess()) && tokenStore.getAccess() !== sentToken
      const refreshed = alreadyRotated || (await refreshSession()) // may throw a transient ApiError
      if (!refreshed) throw errorFromResponse(res, data, requestId, method)
      ;({ res, data } = await attempt()) // retry the original request exactly once
    }
    if (res.status === 304 && cacheKey && etagCache.has(cacheKey)) {
      data = etagCache.get(cacheKey).data
    } else if (!res.ok) {
      throw errorFromResponse(res, data, requestId, method)
    } else if (cacheKey && res.headers.get('etag')) {
      if (etagCache.size >= ETAG_MAX) etagCache.delete(etagCache.keys().next().value)
      etagCache.set(cacheKey, { etag: res.headers.get('etag'), data })
    }
    return withMeta
      ? {
          data,
          status: res.status,
          headers: res.headers,
          replayed: /^(true|1)$/i.test(res.headers.get('idempotent-replay') || ''),
          requestId,
        }
      : data
  }

  for (let n = 0; ; n++) {
    try {
      return await send()
    } catch (err) {
      if (n < maxRetries && isRetryable(err)) {
        await sleep(cfg.retryBaseMs * 2 ** n + Math.random() * cfg.retryBaseMs)
        continue
      }
      throw err
    }
  }
}

export const get = (path, opts) => request(path, { ...opts, method: 'GET' })
export const post = (path, body, opts) => request(path, { ...opts, method: 'POST', body: body ?? {} })
export const put = (path, body, opts) => request(path, { ...opts, method: 'PUT', body })
export const patch = (path, body, opts) => request(path, { ...opts, method: 'PATCH', body })
export const del = (path, opts) => request(path, { ...opts, method: 'DELETE' })

/** The configured API base (`<origin>/api/v1`), or '' when the configuration is invalid. */
export const getApiBase = () => cfg.baseUrl

export { pickTokens }

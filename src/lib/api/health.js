// Service health (Part 6). `/healthz/` (process is up) and `/readyz/` (dependencies ready) live on the API ORIGIN,
// NOT under /api/v1, and need no auth. Used only by the footer "Service status" link and the maintenance banner's
// "Retry now". Never polled.
import { getApiBase } from './client.js'

const TIMEOUT_MS = 8000

/** API origin = configured base without the /api/v1 suffix. '' when the client is not configured. */
export function getApiOrigin() {
  return String(getApiBase() || '').replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '')
}

/**
 * Probe one health endpoint. Never throws. No credentials, no cookies, no auth header.
 * @returns {Promise<{ok: boolean, status: number}>} status 0 = unreachable / timed out / not configured
 */
export async function checkHealth(kind = 'healthz', { signal } = {}) {
  const path = kind === 'readyz' ? 'readyz/' : 'healthz/'
  const origin = getApiOrigin()
  if (!origin) return { ok: false, status: 0 }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    const res = await fetch(`${origin}/${path}`, { method: 'GET', credentials: 'omit', cache: 'no-store', signal: controller.signal })
    return { ok: res.ok, status: res.status }
  } catch {
    return { ok: false, status: 0 }
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

/** Both probes in parallel: { live, ready } as booleans. */
export async function checkService(opts) {
  const [live, ready] = await Promise.all([checkHealth('healthz', opts), checkHealth('readyz', opts)])
  return { live: live.ok, ready: ready.ok }
}

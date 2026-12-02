// Access AND refresh tokens live in module memory ONLY: never localStorage, sessionStorage, IndexedDB or a JS-written cookie.
// A full page reload therefore ends the session (see AuthContext bootstrap). All token handling goes through this file,
// so moving to an httpOnly refresh cookie later is a change in here and in client.js only.
let tokens = { access: null, refresh: null }
const listeners = new Set()

const snapshot = () => ({ access: tokens.access, refresh: tokens.refresh })

export const tokenStore = {
  /** @returns {{ access: string|null, refresh: string|null }} a copy; mutating it changes nothing */
  get: snapshot,
  getAccess: () => tokens.access,
  getRefresh: () => tokens.refresh,
  /**
   * Replace BOTH tokens in one step (refresh tokens rotate, so the old refresh token must never survive a successful refresh).
   * @param {{ access?: string|null, refresh?: string|null }} next
   */
  set({ access = null, refresh = null } = {}) {
    tokens = { access: access || null, refresh: refresh || null }
    const snap = snapshot()
    listeners.forEach((fn) => fn(snap))
  },
  clear() {
    this.set({ access: null, refresh: null })
  },
  /** Subscribe to token changes. Returns an unsubscribe function. */
  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
}

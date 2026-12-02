// Tiny external store: is some backend endpoint currently answering 503 (maintenance / provider unavailable)?
// The API client reports every response here; the shell banner subscribes with useSyncExternalStore.
//
// Tracked PER ENDPOINT: a 503 on `wallet/` is only cleared by a later success on `wallet/`, not by an unrelated
// request that happens to succeed (otherwise a partial outage would flicker). An entry also expires after
// EXPIRE_MS so a 503 from a one-off write the user never retried cannot pin the banner forever.

const EXPIRE_MS = 120_000
const down = new Map() // endpoint path -> expiry timer id
const listeners = new Set()
let snapshot = false

const emit = () => {
  const next = down.size > 0
  if (next === snapshot) return
  snapshot = next
  listeners.forEach((l) => l())
}

function pathOf(url) {
  try {
    return new URL(url, 'http://local').pathname
  } catch {
    return String(url)
  }
}

/** Called by the API client for every HTTP response. 503 marks the endpoint down; a 2xx/3xx on it clears it. */
export function noteResponseStatus(status, url = '') {
  const path = pathOf(url)
  if (status === 503) {
    clearTimeout(down.get(path))
    const timer = setTimeout(() => { down.delete(path); emit() }, EXPIRE_MS)
    timer.unref?.() // never keep a Node process (tests, SSR) alive for this
    down.set(path, timer)
  } else if (status > 0 && status < 400 && down.has(path)) {
    clearTimeout(down.get(path))
    down.delete(path)
  }
  emit()
}

export const isServiceUnavailable = () => snapshot

export function subscribeServiceStatus(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Tests and logout. */
export function resetServiceStatus() {
  down.forEach(clearTimeout)
  down.clear()
  emit()
}

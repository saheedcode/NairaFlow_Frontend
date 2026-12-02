// Google Identity Services loader. The script is injected once; later callers share the same promise.
// Only the public OAuth client id is ever used (VITE_GOOGLE_CLIENT_ID). There is no client secret in this app.

const SRC = 'https://accounts.google.com/gsi/client'
const LOAD_TIMEOUT_MS = 10000
let loading = null

/** Resolves with `window.google.accounts.id`, or rejects if the script is blocked, offline or too slow to load. */
export function loadGoogleIdentity() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'))
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      const timer = setTimeout(() => {
        s.remove()
        reject(new Error('gis timeout'))
      }, LOAD_TIMEOUT_MS)
      s.src = SRC
      s.async = true
      s.defer = true
      s.onload = () => {
        clearTimeout(timer)
        window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('gis missing'))
      }
      s.onerror = () => {
        clearTimeout(timer)
        reject(new Error('gis blocked'))
      }
      document.head.appendChild(s)
    }).catch((e) => {
      loading = null // allow a later retry
      throw e
    })
  }
  return loading
}

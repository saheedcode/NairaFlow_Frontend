import { useSyncExternalStore } from 'react'

function subscribe(cb) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}
const snapshot = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false)

/** true when the browser believes it is online. `false` is reliable; `true` can be a false positive. */
export const useOnlineStatus = () => useSyncExternalStore(subscribe, snapshot, () => true)

/** Money/profile writes must be disabled while this is true (the API client also refuses them). */
export const useWritesDisabled = () => !useOnlineStatus()

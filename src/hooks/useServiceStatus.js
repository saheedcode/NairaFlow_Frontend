import { useSyncExternalStore } from 'react'
import { isServiceUnavailable, subscribeServiceStatus } from '../lib/api/serviceStatus.js'

/** true while the backend is answering 503 (maintenance / provider unavailable). */
export const useServiceUnavailable = () => useSyncExternalStore(subscribeServiceStatus, isServiceUnavailable, () => false)

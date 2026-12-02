import { notAvailable } from './unavailable.js'

// Wallet-to-wallet transfers and recipient lookup do not exist on the backend. Callers are removed in Part 37.
export const resolveRecipient = notAvailable('Send to a NairaFlow user')
export const quoteTransfer = notAvailable('Send to a NairaFlow user')
export const createTransfer = notAvailable('Send to a NairaFlow user')
export const authorizeTransfer = notAvailable('Send to a NairaFlow user')

// Transaction lifecycle statuses (backend is the only authority; the client never infers one).
export const TX_STATUSES = ['initiated', 'pending_authorization', 'processing', 'successful', 'failed', 'reversed']
export const TERMINAL_STATUSES = ['successful', 'failed', 'reversed']
export const isTerminalStatus = (s) => TERMINAL_STATUSES.includes(s)

export const STATUS_LABELS = {
  initiated: 'Initiated',
  pending_authorization: 'Awaiting authorization',
  processing: 'Processing',
  successful: 'Successful',
  failed: 'Failed',
  reversed: 'Reversed',
  pending: 'Pending', // funding rows (Part 7)
  settled: 'Settled', // commission settlement (Part 17)
}
export const statusLabel = (s) => STATUS_LABELS[s] || String(s || 'Unknown').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

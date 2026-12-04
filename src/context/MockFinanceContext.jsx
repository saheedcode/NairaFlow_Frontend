import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react'

const STORAGE_KEY = 'nairaflow.mock.finance.v1'
const initialState = {
  balanceKobo: 5000000,
  pinHash: null,
  pinLength: null,
  pinAttempts: 0,
  pinLockedUntil: null,
  transactions: [
    { id: 'seed-1', reference: 'NF-SEED-2026-001', type: 'funding', amount: 5100000, fee: 0, totalDebit: 0, recipient: 'Wallet funding', description: 'Wallet opening balance', status: 'successful', createdAt: '2026-12-01T09:30:00.000Z' },
    { id: 'seed-2', reference: 'NF-SEED-2026-002', type: 'airtime', amount: 100000, fee: 0, totalDebit: 100000, recipient: '08012345678', description: 'MTN airtime purchase', status: 'successful', createdAt: '2026-12-02T14:15:00.000Z' },
  ],
  notifications: [
    { id: 'seed-n-1', type: 'transaction', title: 'Wallet opening balance', body: 'Your mock wallet started with ₦51,000 before the sample airtime purchase.', read: false, createdAt: '2026-12-01T09:30:00.000Z', link: '/dashboard/transactions' },
  ],
}

let listeners = new Set()
let memoryState = load()

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved && Number.isSafeInteger(saved.balanceKobo) && Array.isArray(saved.transactions) && Array.isArray(saved.notifications)) return saved
  } catch {
    // Storage is optional; the in-memory mock continues to work.
  }
  return structuredClone(initialState)
}

function persist(next) {
  memoryState = next
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* still works for this session */ }
  listeners.forEach((listener) => listener())
}

function listen(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot() {
  return memoryState
}

const formatRef = (type) => `NF-${type.slice(0, 3).toUpperCase()}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
export const createMockIntentKey = () => `mock-intent-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
const money = (kobo) => `₦${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
async function pinHash(pin) {
  const bytes = new TextEncoder().encode(`nairaflow-simulated:${pin}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

const MockFinanceContext = createContext(null)

export function MockFinanceProvider({ children }) {
  const state = useSyncExternalStore(listen, getSnapshot, getSnapshot)

  const notify = useCallback((notification) => {
    persist({
      ...memoryState,
      notifications: [{ id: `n-${Date.now()}-${Math.random()}`, read: false, createdAt: new Date().toISOString(), ...notification }, ...memoryState.notifications],
    })
  }, [])

  const createTransaction = useCallback((input) => {
    const replay = input.idempotencyKey
      ? memoryState.transactions.find((transaction) => transaction.idempotencyKey === input.idempotencyKey)
      : null
    if (replay) return replay
    const tx = {
      id: `tx-${Date.now()}-${Math.random()}`,
      reference: input.reference || formatRef(input.type),
      type: input.type,
      amount: input.amount,
      fee: input.fee || 0,
      totalDebit: input.totalDebit ?? input.amount,
      recipient: input.recipient || '',
      description: input.description || '',
      status: input.status || 'successful',
      ...(input.failureMessage ? { failureMessage: input.failureMessage } : {}),
      createdAt: new Date().toISOString(),
      ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    }
    const next = { ...memoryState, transactions: [tx, ...memoryState.transactions] }
    if (tx.status === 'successful') {
      if (tx.type === 'funding') next.balanceKobo = memoryState.balanceKobo + tx.amount
      else next.balanceKobo = memoryState.balanceKobo - tx.totalDebit
    }
    persist(next)
    notify({ type: 'transaction', title: tx.status === 'successful' ? 'Transaction successful' : 'Transaction update', body: `${tx.description || tx.type} • ${money(tx.amount)} • ${tx.status}`, link: '/dashboard/transactions' })
    return tx
  }, [notify])

  const fundWallet = useCallback((amountKobo, method, idempotencyKey) => {
    if (!Number.isSafeInteger(amountKobo) || amountKobo < 10000) throw new Error('Enter a valid amount of at least ₦100.')
    return createTransaction({ type: 'funding', amount: amountKobo, fee: 0, totalDebit: 0, recipient: method, description: `Wallet funding via ${method}`, idempotencyKey })
  }, [createTransaction])

  const debitTransaction = useCallback((input) => {
    const total = input.totalDebit ?? input.amount
    if (!Number.isSafeInteger(total) || total <= 0) throw new Error('Enter a valid amount.')
    const replay = input.idempotencyKey
      ? memoryState.transactions.find((transaction) => transaction.idempotencyKey === input.idempotencyKey)
      : null
    if (replay) {
      if (replay.status !== 'successful') throw new Error(replay.failureMessage || 'This transaction previously failed.')
      return replay
    }
    if (memoryState.balanceKobo < total) {
      const failedTransaction = createTransaction({
        ...input,
        status: 'failed',
        failureMessage: 'Insufficient available balance.',
        description: input.description || 'Failed transaction: insufficient balance',
        totalDebit: total,
      })
      const error = new Error('Insufficient available balance.')
      error.transaction = failedTransaction
      throw error
    }
    return createTransaction({ ...input, totalDebit: total })
  }, [createTransaction])

  const setPin = useCallback(async (pin) => {
    if (!/^\d{4}$/.test(pin) && !/^\d{6}$/.test(pin)) throw new Error('Choose a 4-digit or 6-digit PIN.')
    persist({ ...memoryState, pinHash: await pinHash(pin), pinLength: pin.length, pinAttempts: 0, pinLockedUntil: null })
  }, [])

  const verifyPin = useCallback(async (pin) => {
    if (!memoryState.pinHash) return { ok: false, reason: 'no_pin', remaining: 0 }
    if (memoryState.pinLockedUntil && Date.now() < memoryState.pinLockedUntil) {
      const seconds = Math.ceil((memoryState.pinLockedUntil - Date.now()) / 1000)
      return { ok: false, reason: 'locked', seconds }
    }
    const ok = await pinHash(pin) === memoryState.pinHash
    if (ok) {
      persist({ ...memoryState, pinAttempts: 0, pinLockedUntil: null })
      return { ok: true, remaining: 3 }
    }
    const attempts = memoryState.pinAttempts + 1
    const remaining = Math.max(0, 3 - attempts)
    if (attempts >= 3) {
      const until = Date.now() + 5 * 60 * 1000
      persist({ ...memoryState, pinAttempts: attempts, pinLockedUntil: until })
      return { ok: false, reason: 'locked', seconds: 300, remaining: 0 }
    }
    persist({ ...memoryState, pinAttempts: attempts })
    return { ok: false, reason: 'incorrect', remaining }
  }, [])

  const markRead = useCallback((id) => persist({ ...memoryState, notifications: memoryState.notifications.map((n) => n.id === id ? { ...n, read: true } : n) }), [])
  const markAllRead = useCallback(() => persist({ ...memoryState, notifications: memoryState.notifications.map((n) => ({ ...n, read: true })) }), [])
  const deleteNotification = useCallback((id) => persist({ ...memoryState, notifications: memoryState.notifications.filter((n) => n.id !== id) }), [])
  const resetPin = useCallback(() => persist({ ...memoryState, pinHash: null, pinLength: null, pinAttempts: 0, pinLockedUntil: null }), [])

  const value = useMemo(() => ({
    state, fundWallet, debitTransaction, createTransaction, setPin, verifyPin, resetPin, markRead, markAllRead, deleteNotification,
  }), [state, fundWallet, debitTransaction, createTransaction, setPin, verifyPin, resetPin, markRead, markAllRead, deleteNotification])

  return <MockFinanceContext.Provider value={value}>{children}</MockFinanceContext.Provider>
}

export function useMockFinance() {
  const value = useContext(MockFinanceContext)
  if (!value) throw new Error('useMockFinance must be used inside MockFinanceProvider')
  return value
}

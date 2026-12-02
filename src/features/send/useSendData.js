import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { resolveRecipient } from '../../lib/api/transfers.js'
import { listTransactions } from '../../lib/api/transactions.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { looksResolvable, normalizeIdentifier, normalizeRecipient, recentRecipientsFrom, secondsLeft } from './adapters.js'

const DEBOUNCE_MS = 500

function useEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && WALLET_ROLES.includes(role)
}

/** Value that only changes after the user stops typing. */
export function useDebounced(value, ms = DEBOUNCE_MS) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/**
 * Debounced `recipients/resolve/`. state: idle | typing | resolving | found | error.
 * Not found, self-transfer and rate-limit all arrive as `error` (the page shows the friendly message).
 * Resolving is a read, so a failure is never retried automatically (a rate limit must not be hammered).
 */
export function useResolveRecipient(rawInput) {
  const enabled = useEnabled()
  const identifier = normalizeIdentifier(rawInput)
  const debounced = useDebounced(identifier)
  const ready = enabled && looksResolvable(debounced) && debounced === identifier
  const q = useQuery({
    queryKey: keys.recipient(debounced),
    queryFn: ({ signal }) => resolveRecipient(debounced, { signal }),
    enabled: ready,
    retry: false,
    staleTime: 60_000,
    gcTime: 60_000,
  })
  const recipient = useMemo(() => (ready && q.data ? normalizeRecipient(q.data, debounced) : null), [ready, q.data, debounced])
  let state = 'idle'
  if (identifier && !looksResolvable(identifier)) state = 'idle'
  else if (identifier && (debounced !== identifier || !ready)) state = looksResolvable(identifier) ? 'typing' : 'idle'
  else if (ready && q.isFetching) state = 'resolving'
  else if (ready && q.isError) state = 'error'
  else if (ready && recipient) state = 'found'
  else if (ready && q.isSuccess) state = 'error' // answered but with no usable name: do not proceed
  return { state, recipient, error: ready && q.isError ? q.error : null, identifier }
}

/** People you have sent money to, derived from real transfer history (no hardcoded contacts). */
export function useRecentTransfers() {
  const enabled = useEnabled()
  const params = { limit: 30 }
  const q = useQuery({
    queryKey: keys.transactions(params),
    queryFn: ({ signal }) => listTransactions(params, { signal }),
    enabled,
    staleTime: 30_000,
  })
  const recipients = useMemo(() => recentRecipientsFrom(q.data), [q.data])
  return { ...q, recipients }
}

/** Whole seconds until `expiresAtMs` (null when unknown), ticking once a second. */
export function useSecondsLeft(expiresAtMs) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (expiresAtMs === null || expiresAtMs === undefined) return undefined
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [expiresAtMs])
  return secondsLeft(expiresAtMs ?? null, now)
}

import { useEffect, useMemo, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { shouldRetry } from '../../lib/queryClient.js'
import { createStore, getMerchantSummary, listIncoming, listStores, updateStore } from '../../lib/api/merchant.js'
import { useIdempotentSubmit } from '../../hooks/useIdempotentSubmit.js'
import {
  INCOMING_LIMIT, INCOMING_POLL_MS, isMissingEndpoint, newIncomingSince, normalizeIncoming, normalizeMerchantSummary, normalizeStores, storeBody,
} from './adapters.js'

/** Merchant queries only run for a signed-in merchant. The backend still enforces it (a 403 is shown as such). */
function useMerchantEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && role === 'merchant'
}

/** 4xx (a 403, a missing optional endpoint) will not change on retry; anything else retries like the rest of the app. */
const retryMerchant = shouldRetry

/** merchant/summary/: today's total as the BACKEND computed it. Refetches on focus and whenever a new payment arrives. */
export function useMerchantSummary() {
  const enabled = useMerchantEnabled()
  const q = useQuery({
    queryKey: keys.merchantSummary(),
    queryFn: ({ signal }) => getMerchantSummary({ signal }),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    retry: retryMerchant,
  })
  const summary = useMemo(() => normalizeMerchantSummary(q.data), [q.data])
  return { ...q, summary, unavailable: isMissingEndpoint(q.error) }
}

/**
 * Incoming transfers feed. Polls every 15s while the tab is visible (TanStack pauses hidden tabs) and on focus.
 * `latestNew` holds the payments that arrived since the previous refresh so the page can announce them to screen
 * readers; the first load announces nothing. When something new arrives, today's total and the balance are refetched
 * so every figure on the page comes from the backend again (the client never adds the new payment up itself).
 */
export function useIncomingFeed({ storeId = '', limit = INCOMING_LIMIT } = {}) {
  const enabled = useMerchantEnabled()
  const qc = useQueryClient()
  const params = useMemo(() => ({ limit, ...(storeId ? { store: storeId } : {}) }), [limit, storeId])
  const q = useQuery({
    queryKey: keys.merchantIncoming(params),
    queryFn: ({ signal }) => listIncoming(params, { signal }),
    enabled,
    staleTime: 5_000,
    refetchInterval: INCOMING_POLL_MS,
    refetchOnWindowFocus: true,
    retry: retryMerchant,
  })
  const rows = useMemo(() => normalizeIncoming(q.data), [q.data])

  const seen = useRef(null)
  const latestNew = useMemo(() => (seen.current ? newIncomingSince(seen.current, rows) : []), [rows])
  useEffect(() => {
    if (!q.data) return
    const fresh = newIncomingSince(seen.current, rows)
    seen.current = new Set(rows.map((r) => r.key))
    if (fresh.length) {
      qc.invalidateQueries({ queryKey: keys.merchantSummary() })
      qc.invalidateQueries({ queryKey: keys.wallet() })
    }
  }, [q.data, rows, qc])

  return { ...q, rows, latestNew, unavailable: isMissingEndpoint(q.error) }
}

/** merchant/stores/. `unavailable` means the server has no such endpoint (the page says so; it never fakes a list). */
export function useStores() {
  const enabled = useMerchantEnabled()
  const q = useQuery({
    queryKey: keys.merchantStores(),
    queryFn: ({ signal }) => listStores({}, { signal }),
    enabled,
    staleTime: 20_000,
    refetchOnWindowFocus: true,
    retry: retryMerchant,
  })
  const stores = useMemo(() => normalizeStores(q.data), [q.data])
  return { ...q, stores, unavailable: isMissingEndpoint(q.error) }
}

/**
 * Create a store with the idempotent submit hook: one Idempotency-Key per form intent, reused on retry, so a timeout
 * followed by a retry can never create two stores. A network error/timeout is `confirming`, not failed.
 */
export function useCreateStore() {
  const qc = useQueryClient()
  const submit = useIdempotentSubmit((values, opts) => createStore(storeBody(values), opts))
  const refresh = () => qc.invalidateQueries({ queryKey: keys.merchantStores() })
  return { ...submit, refresh }
}

/** PATCH merchant/stores/<id>/. Saving the same values twice is harmless, so a plain mutation is enough. */
export function useUpdateStore() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, values }) => updateStore(id, storeBody(values, { editing: true })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.merchantStores() }),
  })
}

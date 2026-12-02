import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { useIdempotentSubmit } from '../../hooks/useIdempotentSubmit.js'
import { keys } from '../../lib/queryKeys.js'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { shouldRetry } from '../../lib/queryClient.js'
import { createDispute, getDispute, listDisputes } from '../../lib/api/disputes.js'
import { signUpload } from '../../lib/api/media.js'
import { getTransaction } from '../../lib/api/transactions.js'
import { checkFile, uploadToCloudinary } from '../../lib/upload.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { normalizeDetail } from '../transactions/adapters.js'
import { ATTACHMENT_RULES, buildReportBody, disputeParamsFromFilters, firstOpenDispute, nextCursorOf, normalizeDispute, normalizeDisputes, slaHoursOf } from './adapters.js'

export const DISPUTE_PAGE_SIZE = 20
export const DETAIL_POLL_MS = 30_000 // an open dispute refreshes while the page is visible (TanStack pauses it in hidden tabs)
export const CONFIRM_POLL_MS = 5_000 // after a report whose outcome is unknown: look for it until it shows up

function useEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && WALLET_ROLES.includes(role)
}

/** disputes/ with a server-side status filter and cursor pagination. Refetches on window focus. */
export function useDisputeList(filters) {
  const enabled = useEnabled()
  const params = disputeParamsFromFilters(filters)
  const q = useInfiniteQuery({
    queryKey: keys.disputesList(params),
    queryFn: ({ signal, pageParam }) => listDisputes({ ...params, limit: DISPUTE_PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) }, { signal }),
    initialPageParam: '',
    getNextPageParam: (last) => nextCursorOf(last),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  })
  const rows = useMemo(() => {
    const seen = new Set()
    return (q.data?.pages || []).flatMap(normalizeDisputes).filter((d) => (seen.has(d.reference) ? false : seen.add(d.reference)))
  }, [q.data])
  return { ...q, rows }
}

/** disputes/<ref>/. While the dispute is still open it refreshes every 30s so a status change shows up by itself. */
export function useDisputeDetail(reference) {
  const enabled = useEnabled() && Boolean(reference)
  const q = useQuery({
    queryKey: keys.dispute(reference),
    queryFn: ({ signal }) => getDispute(reference, { signal }),
    enabled,
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const d = normalizeDispute(query.state.data)
      return d && d.open ? DETAIL_POLL_MS : false
    },
  })
  const dispute = useMemo(() => normalizeDispute(q.data), [q.data])
  return { ...q, dispute }
}

/** The transaction being reported (same cache entry as the transaction detail page, no polling here). */
export function useReportedTransaction(reference) {
  const enabled = useEnabled() && Boolean(reference)
  const q = useQuery({
    queryKey: keys.transaction(reference),
    queryFn: ({ signal }) => getTransaction(reference, { signal }),
    enabled,
    staleTime: 30_000,
    retry: shouldRetry,
  })
  return { ...q, transaction: useMemo(() => normalizeDetail(q.data), [q.data]) }
}

/**
 * Is a dispute already open for this transaction? Asked BEFORE the form is shown, so a second report is never offered.
 * With `poll`, it keeps looking (every 5s) - used after a report whose outcome is unknown, until the backend shows it.
 */
export function useDisputesForTransaction(reference, { poll = false } = {}) {
  const enabled = useEnabled() && Boolean(reference)
  const q = useQuery({
    queryKey: keys.disputesList({ transaction: reference }),
    queryFn: ({ signal }) => listDisputes({ transaction: reference, limit: DISPUTE_PAGE_SIZE }, { signal }),
    enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: poll ? CONFIRM_POLL_MS : false,
  })
  const disputes = useMemo(() => (q.data ? normalizeDisputes(q.data).filter((d) => !d.transactionReference || d.transactionReference === reference) : []), [q.data, reference])
  return { ...q, disputes, openDispute: firstOpenDispute(disputes), slaHours: slaHoursOf(q.data) }
}

/**
 * Create a dispute with ONE Idempotency-Key per report (useIdempotentSubmit). Double-clicks submit once; a timeout is
 * "confirming" (never "failed"); editing a field starts a new intent. Every dispute query refreshes on success.
 */
export function useReportDispute() {
  const qc = useQueryClient()
  const submitter = useIdempotentSubmit(async (values, opts) => {
    const result = await createDispute(buildReportBody(values), opts)
    qc.invalidateQueries({ queryKey: ['nf', 'disputes'] })
    return result
  })
  return submitter
}

/**
 * Optional proof (screenshot/PDF): browser checks -> media/sign/ -> straight to Cloudinary (private) with progress.
 * Only the resulting public_id goes to our API. status: idle | uploading | done | error
 */
export function useDisputeAttachment() {
  const [state, setState] = useState({ status: 'idle', progress: 0, name: '', publicId: '', message: '' })
  const abortRef = useRef(null)
  const mounted = useRef(true)
  const busy = useRef(false)
  const patch = useCallback((p) => mounted.current && setState((s) => ({ ...s, ...p })), [])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      abortRef.current?.abort()
    }
  }, [])

  const choose = useCallback(
    async (file) => {
      if (busy.current) return false
      const problem = checkFile(file, ATTACHMENT_RULES)
      if (problem) {
        patch({ status: 'error', progress: 0, name: '', publicId: '', message: problem })
        return false
      }
      busy.current = true
      const ctrl = new AbortController()
      abortRef.current = ctrl
      patch({ status: 'uploading', progress: 0, name: file.name, publicId: '', message: '' })
      try {
        const payload = await signUpload({ purpose: 'dispute' })
        const res = await uploadToCloudinary(file, payload, { signal: ctrl.signal, onProgress: (progress) => patch({ progress }) })
        patch({ status: 'done', progress: 100, publicId: res.publicId, message: '' })
        return true
      } catch (error) {
        if (error?.name === 'AbortError') return false
        patch({ status: 'error', progress: 0, name: '', publicId: '', message: getErrorMessage(error) })
        return false
      } finally {
        busy.current = false
      }
    },
    [patch]
  )
  const remove = useCallback(() => {
    abortRef.current?.abort()
    busy.current = false
    patch({ status: 'idle', progress: 0, name: '', publicId: '', message: '' })
  }, [patch])
  return { ...state, uploading: state.status === 'uploading', choose, remove }
}

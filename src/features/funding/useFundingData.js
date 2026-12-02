import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { getFundingAccount, listFunding } from '../../lib/api/wallet.js'
import { invalidateAfterMoneyAction } from '../../lib/queryClient.js'
import { formatNaira } from '../../lib/money.js'
import { useToast } from '../../components/ui/index.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { fundingStatus, nextCursorOf, normalizeFundingAccount, normalizeFundingPage } from './adapters.js'

export const PENDING_ACCOUNT_POLL_LIMIT_MS = 90_000 // after this, "taking longer than usual" + manual refresh (no endless spinner)
export const HISTORY_POLL_MS = 12_000
export const HISTORY_PAGE_SIZE = 20

/** Backoff for the "account is being prepared" poll: 3s, 5s, 8s, 13s, then 15s. */
export const accountPollDelay = (n) => Math.min(15_000, Math.round(3000 * 1.6 ** n))

function useEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && WALLET_ROLES.includes(role)
}

/**
 * wallet/funding-account/. While the backend says `pending` it polls with backoff for up to 90s, then stops and
 * reports `slow` so the page can say "taking longer than usual" and offer a manual refresh. Polling pauses in
 * hidden tabs (TanStack's default).
 */
export function useFundingAccount() {
  const enabled = useEnabled()
  const [slow, setSlow] = useState(false)
  const [round, setRound] = useState(0) // bumps on manual refresh, restarting the 90s window
  const startedAt = useRef(Date.now())

  const q = useQuery({
    queryKey: keys.fundingAccount(),
    queryFn: ({ signal }) => getFundingAccount({ signal }),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const acct = normalizeFundingAccount(query.state.data)
      if (!acct || acct.state !== 'pending') return false
      if (Date.now() - startedAt.current >= PENDING_ACCOUNT_POLL_LIMIT_MS) return false
      return accountPollDelay(query.state.dataUpdateCount)
    },
  })
  const account = useMemo(() => normalizeFundingAccount(q.data), [q.data])
  const pending = account?.state === 'pending'

  useEffect(() => {
    if (!pending) return undefined
    const left = Math.max(0, PENDING_ACCOUNT_POLL_LIMIT_MS - (Date.now() - startedAt.current))
    const t = setTimeout(() => setSlow(true), left)
    return () => clearTimeout(t)
  }, [pending, round])

  useEffect(() => {
    if (account && account.state !== 'pending') setSlow(false)
  }, [account])

  const { refetch } = q
  const refresh = useCallback(() => {
    startedAt.current = Date.now()
    setSlow(false)
    setRound((r) => r + 1)
    return refetch()
  }, [refetch])

  return { ...q, account, slow: pending && slow, refresh }
}

/** wallet/funding/ with an optional status filter and cursor pagination. Refreshes every ~12s while a row is pending. */
export function useFundingHistory(status = '') {
  const enabled = useEnabled()
  const params = status ? { status } : {}
  const q = useInfiniteQuery({
    queryKey: keys.funding(params),
    queryFn: ({ signal, pageParam }) => listFunding({ ...params, limit: HISTORY_PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) }, { signal }),
    initialPageParam: '',
    getNextPageParam: (last) => nextCursorOf(last),
    enabled,
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const pages = query.state.data?.pages || []
      return pages.some((p) => normalizeFundingPage(p).some((i) => i.status === 'pending')) ? HISTORY_POLL_MS : false
    },
  })
  const items = useMemo(() => (q.data?.pages || []).flatMap(normalizeFundingPage), [q.data])
  return { ...q, items, hasPending: items.some((i) => i.status === 'pending') }
}

/**
 * Shows "₦X received" once when a funding row turns successful while the page is open, then refreshes balance,
 * transactions and notifications. The first load only records what already exists (no toast storm on open).
 * In a filtered list a row is only announced if we had seen it pending, so browsing old credits never toasts.
 */
export function useFundingCreditToast(items, isAllFilter, loaded) {
  const toast = useToast()
  const qc = useQueryClient()
  const seen = useRef(new Map()) // key -> last known status
  const seeded = useRef(false)

  useEffect(() => {
    if (!loaded) return
    const credits = []
    for (const it of items) {
      const prev = seen.current.get(it.key)
      if (seeded.current && it.status === 'successful' && (prev === 'pending' || (prev === undefined && isAllFilter))) credits.push(it)
      seen.current.set(it.key, fundingStatus(it.status))
    }
    seeded.current = true
    if (!credits.length) return
    for (const c of credits) toast.success(c.amountKobo === null ? 'Wallet funded' : `${formatNaira(c.amountKobo)} received`)
    invalidateAfterMoneyAction(qc)
  }, [items, isAllFilter, loaded, toast, qc])
}

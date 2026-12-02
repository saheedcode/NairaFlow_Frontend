import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { kycQuery, walletQuery } from '../../lib/queries.js'
import { listTransactions } from '../../lib/api/transactions.js'
import { lastDayKeys } from '../../lib/dates.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { buildOverview, hasMorePages, normalizeKyc, normalizeTransactions, normalizeWallet } from './adapters.js'

export const RECENT_LIMIT = 5
export const OVERVIEW_DAYS = 30
export const OVERVIEW_PAGE_SIZE = 100

// Every key sits under ['nf', 'wallet' | 'transactions' | 'kyc'], so invalidateAfterMoneyAction() refreshes all of
// these blocks after a money action. Wallet and transactions also refetch on window focus.
function useEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && WALLET_ROLES.includes(role)
}

/** Wallet block: balance, currency, status, limits and today's usage. */
export function useWalletBlock() {
  const enabled = useEnabled()
  const q = useQuery({ ...walletQuery(), enabled })
  const wallet = useMemo(() => normalizeWallet(q.data), [q.data])
  return { ...q, wallet }
}

/** KYC block. Limits may come from kyc/status/ or wallet/, so it reads both (the wallet query is shared with the shell). */
export function useKycBlock() {
  const enabled = useEnabled()
  const q = useQuery({ ...kycQuery(), enabled, staleTime: 30_000, refetchOnWindowFocus: true })
  const w = useQuery({ ...walletQuery(), enabled })
  const kyc = useMemo(() => normalizeKyc(q.data, w.data), [q.data, w.data])
  return { ...q, kyc }
}

/** wallet/transactions/?page_size=5 */
export function useRecentTransactions() {
  const enabled = useEnabled()
  const params = { page_size: RECENT_LIMIT }
  const q = useQuery({
    queryKey: keys.transactions(params),
    queryFn: ({ signal }) => listTransactions(params, { signal }),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  })
  const transactions = useMemo(() => normalizeTransactions(q.data).slice(0, RECENT_LIMIT), [q.data])
  return { ...q, transactions }
}

/**
 * Last-30-days activity for the stat tiles and the chart. There is no analytics endpoint, so this reads one page of
 * wallet/transactions/ for the window (date_from/date_to, page_size 100) and sums successful rows (display only).
 * `partial` means the backend has more rows than this page, so the numbers are "latest activity" and the UI says so
 * instead of presenting them as complete. `total` is the backend's own row count when it sends one.
 */
export function useOverview() {
  const enabled = useEnabled()
  const dayKeys = lastDayKeys(OVERVIEW_DAYS)
  const params = { date_from: dayKeys[0], date_to: dayKeys[dayKeys.length - 1], page_size: OVERVIEW_PAGE_SIZE }
  const q = useQuery({
    queryKey: keys.transactions(params),
    queryFn: ({ signal }) => listTransactions(params, { signal }),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
  const partial = hasMorePages(q.data)
  const overview = useMemo(() => (q.data ? buildOverview(normalizeTransactions(q.data), { days: OVERVIEW_DAYS, partial }) : null), [q.data, partial])
  const total = Number.isSafeInteger(q.data?.count) ? q.data.count : overview?.totals.count ?? null
  return { ...q, overview, partial, total }
}

const HIDE_KEY = 'nf.dashboard.balanceHidden'

/** Balance show/hide, remembered on this device. localStorage is a convenience only: if it is unavailable we still work. */
export function useBalanceHidden() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE_KEY) === '1'
    } catch {
      return false
    }
  })
  const toggle = useCallback(() => {
    setHidden((h) => {
      const next = !h
      try {
        localStorage.setItem(HIDE_KEY, next ? '1' : '0')
      } catch {
        /* storage blocked: the toggle still works for this visit */
      }
      return next
    })
  }, [])
  return [hidden, toggle]
}

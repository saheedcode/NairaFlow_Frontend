import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { getAirtimeCatalog } from '../../lib/api/bills.js'
import { listTransactions } from '../../lib/api/transactions.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { normalizeCatalog, recentNumbersFrom, recentPurchasesFrom } from './adapters.js'

function useEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && WALLET_ROLES.includes(role)
}

/** airtime/catalog/: networks, airtime bounds and data plans. Prices change rarely: cache for 10 minutes. */
export function useAirtimeCatalog() {
  const enabled = useEnabled()
  const q = useQuery({ queryKey: keys.airtimeCatalog(), queryFn: ({ signal }) => getAirtimeCatalog({ signal }), enabled, staleTime: 10 * 60_000 })
  const catalog = useMemo(() => normalizeCatalog(q.data), [q.data])
  return { ...q, catalog }
}

const RECENT_PARAMS = { limit: 30 }
/** Recent purchases and numbers, derived from real transaction history (no separate endpoint, no sample data). */
export function useRecentPurchases() {
  const enabled = useEnabled()
  const q = useQuery({
    queryKey: keys.transactions(RECENT_PARAMS),
    queryFn: ({ signal }) => listTransactions(RECENT_PARAMS, { signal }),
    enabled,
    staleTime: 15_000,
  })
  const recents = useMemo(() => recentPurchasesFrom(q.data, 5), [q.data])
  const numbers = useMemo(() => recentNumbersFrom(recentPurchasesFrom(q.data, 30), 3), [q.data])
  return { ...q, recents, numbers }
}

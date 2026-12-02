import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { EP } from '../../lib/api/endpoints.js'
import { usePageQuery } from '../../hooks/usePaginatedQueries.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { normalizeRows, rangeErrorOf, typeOptions, walletListParams } from './adapters.js'

const NO_ROWS = Object.freeze([])

function useEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && WALLET_ROLES.includes(role)
}

/**
 * wallet/transactions/ with server-side filters and page-number pagination (`page`, `page_size`).
 * The previous page stays on screen while the next one loads (`isPlaceholderData`), so the table never flashes empty.
 * The query is switched off while the date range is invalid: nothing is sent until the dates make sense.
 * The key sits under ['nf','transactions'], so invalidateAfterMoneyAction() refreshes it too.
 * @param {{ filters: object, page: number, pageSize: number }} state
 */
export function useTransactionPage({ filters, page, pageSize }) {
  const authed = useEnabled()
  const rangeError = rangeErrorOf(filters)
  const params = walletListParams(filters)
  const q = usePageQuery({
    queryKey: keys.transactionsList(),
    path: EP.wallet.transactions,
    page,
    pageSize,
    params,
    enabled: authed && !rangeError,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  })
  // While the range is invalid the query is off, but TanStack may still hold the previous page: never show or export it.
  const data = rangeError ? undefined : q.data
  const rows = useMemo(() => (data ? normalizeRows(data.results) : NO_ROWS), [data])
  return {
    ...q,
    data,
    rows,
    rangeError,
    // While the next page loads, TanStack keeps the old rows: the page number and range text follow the rows on screen.
    page: data ? data.page : page,
    pageSize,
    total: data ? data.count : null,
    totalPages: data?.totalPages ?? null,
    hasNext: Boolean(data?.hasNext),
    hasPrevious: Boolean(data?.hasPrevious),
  }
}

/**
 * Type dropdown options: every type seen in rows so far (kept for the life of the page, so choosing one type does not
 * make the others vanish from the list) plus the one in the URL. Memory only, never stored.
 * @param {Array<{ type: string }>} rows
 * @param {string} selected
 */
export function useTypeOptions(rows, selected) {
  const [seen, setSeen] = useState(() => new Set())
  useEffect(() => {
    setSeen((prev) => {
      let next = prev
      for (const r of rows) {
        if (!r.type || next.has(r.type)) continue
        if (next === prev) next = new Set(prev)
        next.add(r.type)
      }
      return next
    })
  }, [rows])
  return useMemo(() => typeOptions(seen, selected), [seen, selected])
}

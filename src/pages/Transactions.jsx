import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeftRight } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { useToast } from '../components/ui/index.js'
import { EMPTY_FILTERS, listStateFromParams, paramsWithList } from '../features/transactions/adapters.js'
import { buildCsv, downloadCsv } from '../features/transactions/csv.js'
import { useTransactionPage, useTypeOptions } from '../features/transactions/useTransactionsData.js'
import TransactionPanel from '../features/transactions/TransactionPanel.jsx'
import { TransactionActions, TransactionFilters, TransactionResults } from '../features/transactions/TransactionsBlocks.jsx'

/**
 * Transactions, rebuilt on GET wallet/transactions/. Everything that shapes the list lives in the URL
 * (?direction=&type=&status=&date_from=&date_to=&page=&page_size=) so a view can be shared, bookmarked and survives a
 * refresh. Changing a filter or the page size goes back to page 1. Unknown or malformed values in the URL are ignored.
 * A row opens a details dialog built from the fetched row (there is no detail endpoint).
 */
export default function Transactions() {
  const [params, setParams] = useSearchParams()
  const { filters, page, pageSize } = useMemo(() => listStateFromParams(params), [params])
  const toast = useToast()
  const list = useTransactionPage({ filters, page, pageSize })
  const typeOptions = useTypeOptions(list.rows, filters.type)

  // Always read the CURRENT url state inside the updater, so two quick changes never overwrite each other.
  const update = useCallback(
    (change) => setParams((prev) => paramsWithList(prev, change(listStateFromParams(prev)))),
    [setParams]
  )
  const changeFilters = useCallback((patch) => update((s) => ({ ...s, filters: { ...s.filters, ...patch }, page: 1 })), [update])
  const clear = useCallback(() => update((s) => ({ ...s, filters: EMPTY_FILTERS, page: 1 })), [update])
  const goToPage = useCallback((n) => update((s) => ({ ...s, page: Math.max(1, n) })), [update])
  const changePageSize = useCallback((n) => update((s) => ({ ...s, pageSize: n, page: 1 })), [update])

  // The details dialog shows the row that was fetched. If a refetch brings a newer copy of it, show that one.
  const [selected, setSelected] = useState(null)
  const openTx = selected ? list.rows.find((r) => r.key === selected.key) ?? selected : null

  function exportCsv() {
    try {
      downloadCsv(buildCsv(list.rows))
    } catch {
      toast.error("Couldn't create the CSV file. Please try again.")
    }
  }

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[1280px] space-y-6">
        <HeaderWash />
        <PageHeader icon={ArrowLeftRight} title="Transactions" subtitle="View and manage all your transactions in one place">
          <TransactionActions list={list} onExport={exportCsv} />
        </PageHeader>
        <TransactionFilters filters={filters} typeOptions={typeOptions} rangeError={list.rangeError} onChange={changeFilters} onClear={clear} />
        <TransactionResults list={list} filters={filters} onClear={clear} onPage={goToPage} onPageSize={changePageSize} onOpen={setSelected} />
        <TransactionPanel tx={openTx} onClose={() => setSelected(null)} />
      </div>
    </DashboardLayout>
  )
}

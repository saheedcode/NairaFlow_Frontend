import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ReceiptText } from 'lucide-react'
import { HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { useToast } from '../components/ui/index.js'
import { EMPTY_COMMISSION_FILTERS, commissionFiltersFromParams, commissionParamsWithFilters } from '../features/admin/adapters.js'
import { CommissionActions, CommissionDetail, CommissionFilters, CommissionResults } from '../features/admin/CommissionBlocks.jsx'
import { downloadCommissionCsv } from '../features/admin/csv.js'
import { useCommissionList } from '../features/admin/useAdminData.js'

/**
 * Commission history. Filters live in the URL (?from=&to=&status=&settlement=&reference=&sender=&recipient=) so a view can
 * be shared and survives a refresh. Cursor pagination, row detail, and an injection-safe CSV of the loaded rows.
 */
export default function AdminCommissions() {
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => commissionFiltersFromParams(params), [params])
  const toast = useToast()
  const list = useCommissionList(filters)
  const [open, setOpen] = useState(null)

  const change = useCallback(
    (patch, { replace = false } = {}) => setParams((prev) => commissionParamsWithFilters(prev, { ...commissionFiltersFromParams(prev), ...patch }), { replace }),
    [setParams]
  )
  const clear = useCallback(() => setParams((prev) => commissionParamsWithFilters(prev, EMPTY_COMMISSION_FILTERS)), [setParams])

  function exportCsv() {
    try {
      downloadCommissionCsv(list.rows)
    } catch {
      toast.error("Couldn't create the CSV file. Please try again.")
    }
  }

  return (
    <div className="relative mx-auto max-w-[1280px] space-y-6">
      <HeaderWash />
      <PageHeader icon={ReceiptText} title="Commission history" subtitle="Every transaction that earned the platform a commission">
        <CommissionActions list={list} onExport={exportCsv} />
      </PageHeader>
      <CommissionFilters filters={filters} onChange={change} onClear={clear} />
      <CommissionResults list={list} filters={filters} onOpen={setOpen} onClear={clear} />
      <CommissionDetail row={open} onClose={() => setOpen(null)} />
    </div>
  )
}

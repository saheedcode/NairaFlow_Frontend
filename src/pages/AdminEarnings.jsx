import { Wallet } from 'lucide-react'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { AdminErrorState, RefreshBar } from '../features/admin/AdminShared.jsx'
import { SummaryTiles } from '../features/admin/EarningsBlocks.jsx'
import { useEarningsSummary } from '../features/admin/useAdminData.js'
import { isForbidden } from '../features/admin/adapters.js'
import { Link } from 'react-router-dom'

/** Platform earnings summary using only the values provided by the backend contract. */
export default function AdminEarnings() {
  const q = useEarningsSummary()
  const failed = q.isError && !q.summary
  return (
    <div className="relative mx-auto max-w-[1280px] space-y-6">
      <HeaderWash />
      <PageHeader icon={Wallet} title="Platform earnings" subtitle="Commission and fees earned by NairaFlow">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/admin/earnings/withdrawals" className="btn-outline">Earnings withdrawals</Link>
          {!failed && <RefreshBar at={q.dataUpdatedAt ? new Date(q.dataUpdatedAt).toISOString() : null} onRefresh={() => q.refetch()} fetching={q.isFetching && !q.isPending} />}
        </div>
      </PageHeader>

      {failed ? (
        <Card><AdminErrorState error={q.error} title="Couldn't load platform earnings" onRetry={() => q.refetch()} retrying={q.isFetching} /></Card>
      ) : (
        <>
          {q.isError && !isForbidden(q.error) && (
            <p role="alert" className="rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">We couldn't refresh these figures. Showing what we last loaded.</p>
          )}
          <SummaryTiles summary={q.summary} loading={q.isPending} />
        </>
      )}
    </div>
  )
}

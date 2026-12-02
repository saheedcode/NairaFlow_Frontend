import { Percent } from 'lucide-react'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { EmptyState, Skeleton } from '../components/ui/index.js'
import { AdminErrorState, RefreshBar } from '../features/admin/AdminShared.jsx'
import { CurrentRate, RateEditor, RateHistory } from '../features/admin/RateBlocks.jsx'
import { useCommissionRule } from '../features/admin/useAdminData.js'

/** Commission settings: the current rate (basis points shown as %), a change form with a required reason, and the change history. */
export default function AdminCommissionSettings() {
  const q = useCommissionRule()
  let body
  if (q.isPending) {
    body = <div className="grid gap-6 lg:grid-cols-2" aria-busy="true"><Card><Skeleton className="h-40" /></Card><Card><Skeleton className="h-40" /></Card></div>
  } else if (q.isError && !q.rule) {
    body = <Card><AdminErrorState error={q.error} title="Couldn't load the commission settings" onRetry={() => q.refetch()} retrying={q.isFetching} /></Card>
  } else if (!q.rule) {
    body = <Card><EmptyState icon={Percent} title="No commission rate rule found" description="The server didn't return a commission-rate rule, so there is nothing to change here." /></Card>
  } else {
    body = (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <div className="space-y-6">
          <CurrentRate rule={q.rule} />
          <RateHistory ruleKey={q.rule.key} />
        </div>
        <RateEditor key={q.rule.key} rule={q.rule} />
      </div>
    )
  }
  return (
    <div className="relative mx-auto max-w-[1280px] space-y-6">
      <HeaderWash />
      <PageHeader icon={Percent} title="Commission settings" subtitle="The platform commission rate and who changed it">
        {!q.isPending && !(q.isError && !q.rule) && <RefreshBar at={q.dataUpdatedAt || null} onRefresh={() => q.refetch()} fetching={q.isFetching} />}
      </PageHeader>
      {body}
    </div>
  )
}

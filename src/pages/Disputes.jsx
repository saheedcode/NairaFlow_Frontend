import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Flag } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader, Tabs } from '../components/dashboard/ui.jsx'
import { Button } from '../components/ui/index.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { DisputeListError, DisputeListSkeleton, DisputeRow, ExpectationsCard, NoDisputes } from '../features/disputes/DisputeBlocks.jsx'
import { STATUS_FILTERS, disputeFiltersFromParams } from '../features/disputes/adapters.js'
import { useDisputeList } from '../features/disputes/useDisputesData.js'

export default function Disputes() {
  const [params, setParams] = useSearchParams()
  const filters = disputeFiltersFromParams(params)
  usePageTitle('My reports')
  const list = useDisputeList(filters)
  // The filter lives in the URL (shareable, survives refresh). An unknown ?status= is ignored by disputeFiltersFromParams.
  const setStatus = useCallback((status) => setParams(status ? { status } : {}, { replace: true }), [setParams])
  const tabs = STATUS_FILTERS.map((f) => ({ id: f.value || 'all', label: f.label }))

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-3xl space-y-6">
        <HeaderWash />
        <PageHeader icon={Flag} title="My reports" subtitle="Problems you reported and where each one stands." />
        <Tabs tabs={tabs} value={filters.status || 'all'} onChange={(id) => setStatus(id === 'all' ? '' : id)} ariaLabel="Filter reports by status" />

        {list.isLoading ? (
          <DisputeListSkeleton />
        ) : list.isError && list.rows.length === 0 ? (
          <DisputeListError error={list.error} onRetry={list.refetch} retrying={list.isFetching} />
        ) : list.rows.length === 0 ? (
          <NoDisputes filtered={Boolean(filters.status)} />
        ) : (
          <>
            <Card className="!p-0">
              <ul className="divide-y divide-slate-100" aria-label="Reports">
                {list.rows.map((d) => <DisputeRow key={d.reference} d={d} />)}
              </ul>
            </Card>
            {list.isError && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">
                We couldn't refresh your reports. <button type="button" className="underline" onClick={() => (list.hasNextPage ? list.fetchNextPage() : list.refetch())}>Try again</button>
              </p>
            )}
            {list.hasNextPage && (
              <div className="flex justify-center">
                <Button variant="outline" loading={list.isFetchingNextPage} loadingText="Loading…" onClick={() => list.fetchNextPage()}>Load more</Button>
              </div>
            )}
          </>
        )}
        <ExpectationsCard />
        <p className="text-center text-sm text-ink-500">To report a new problem, open the transaction and choose “Report a problem”. <Link to="/dashboard/transactions" className="font-bold text-royal underline">View transactions</Link></p>
      </div>
    </DashboardLayout>
  )
}

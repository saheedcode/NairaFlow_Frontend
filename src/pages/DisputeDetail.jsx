import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CircleAlert, Flag } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { EmptyState, ErrorState, Skeleton } from '../components/ui/index.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { DisputeNotice, DisputeSummary, ExpectationsCard, MessagesCard, StatusTimeline } from '../features/disputes/DisputeBlocks.jsx'
import { DISPUTES_PATH } from '../features/disputes/adapters.js'
import { useDisputeDetail } from '../features/disputes/useDisputesData.js'

export default function DisputeDetail() {
  const { reference = '' } = useParams()
  const { dispute, isPending, isError, error, refetch, isFetching } = useDisputeDetail(reference)
  usePageTitle(`Report ${reference}`)

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-3xl space-y-6">
        <HeaderWash />
        <Link to={DISPUTES_PATH} className="inline-flex items-center gap-1.5 text-sm font-bold text-royal hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to my reports
        </Link>
        <PageHeader icon={Flag} title="Report details" subtitle={reference} />

        {isPending ? (
          <div className="space-y-4" aria-busy="true" role="status" aria-label="Loading report">
            <Skeleton className="h-24 w-full !rounded-2xl" />
            <Skeleton className="h-56 w-full !rounded-3xl" />
            <span className="sr-only">Loading…</span>
          </div>
        ) : !dispute ? (
          isError && error?.status !== 404 ? (
            <Card><ErrorState error={error} title="Couldn't load this report" onRetry={refetch} retrying={isFetching} /></Card>
          ) : (
            <Card><EmptyState icon={CircleAlert} title="Report not found" description="It may belong to another account, or the reference is wrong." action={<Link to={DISPUTES_PATH} className="btn-primary">Back to my reports</Link>} /></Card>
          )
        ) : (
          <>
            <DisputeNotice dispute={dispute} />
            <DisputeSummary dispute={dispute} />
            <MessagesCard messages={dispute.messages} />
            <StatusTimeline events={dispute.events} />
            {dispute.open && <ExpectationsCard slaHours={dispute.slaHours} />}
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

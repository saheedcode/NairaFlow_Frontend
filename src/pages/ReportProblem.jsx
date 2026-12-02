import { useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, CircleAlert, Flag } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { EmptyState, ErrorState, Skeleton } from '../components/ui/index.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { detailPath } from '../features/transactions/TransactionsBlocks.jsx'
import { normalizeDispute } from '../features/disputes/adapters.js'
import { ConfirmingCard, ExpectationsCard, ReportForm, ReportReceived, TransactionSummary } from '../features/disputes/DisputeBlocks.jsx'
import { useDisputeAttachment, useDisputesForTransaction, useReportDispute, useReportedTransaction } from '../features/disputes/useDisputesData.js'

const REF_MAX = 64

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" role="status" aria-label="Loading">
      <Skeleton className="h-40 w-full !rounded-3xl" />
      <Skeleton className="h-72 w-full !rounded-3xl" />
      <span className="sr-only">Loading…</span>
    </div>
  )
}

/**
 * "Report a problem". Reached from a transaction (?transaction=<reference>). Before the form is shown we ask the backend
 * whether a dispute is already open for that transaction; if so we show it instead (no duplicate reports). The submit
 * uses one Idempotency-Key per report, a timeout is "Confirming your report" (we look for it, never call it failed).
 */
export default function ReportProblem() {
  const [params] = useSearchParams()
  const reference = (params.get('transaction') || '').trim().slice(0, REF_MAX)
  usePageTitle('Report a problem')

  const txq = useReportedTransaction(reference)
  const report = useReportDispute()
  const attachment = useDisputeAttachment()
  const lastValues = useRef(null)
  const confirming = report.status === 'confirming'
  const open = useDisputesForTransaction(reference, { poll: confirming })

  const sent = report.status === 'success' ? normalizeDispute(report.result) : null
  const found = open.openDispute // the backend already has a report (before we sent one, or after an unknown outcome)

  function submit(values) {
    lastValues.current = values
    return report.submit(values)
  }
  const checkAgain = () => {
    open.refetch()
    if (lastValues.current) report.submit(lastValues.current) // same values = same Idempotency-Key: the backend replays, never duplicates
  }

  let body
  if (!reference) {
    body = (
      <Card>
        <EmptyState icon={Flag} title="Choose a transaction first" description="Open the transaction you have a problem with and choose “Report a problem”." action={<Link to="/dashboard/transactions" className="btn-primary">View transactions</Link>} />
      </Card>
    )
  } else if (report.status === 'success') {
    body = <ReportReceived dispute={sent} replayed={report.replayed} slaHours={open.slaHours} />
  } else if (txq.isPending) {
    body = <PageSkeleton />
  } else if (!txq.transaction) {
    body = txq.isError && txq.error?.status !== 404
      ? <Card><ErrorState error={txq.error} title="Couldn't load this transaction" onRetry={txq.refetch} retrying={txq.isFetching} /></Card>
      : <Card><EmptyState icon={CircleAlert} title="Transaction not found" description="It may belong to another account, or the reference is wrong." action={<Link to="/dashboard/transactions" className="btn-primary">Back to transactions</Link>} /></Card>
  } else if (open.isPending) {
    body = <PageSkeleton />
  } else if (open.isError && !found) {
    body = <Card><ErrorState error={open.error} title="Couldn't check for an existing report" onRetry={open.refetch} retrying={open.isFetching} /></Card>
  } else if (found) {
    body = (
      <>
        <ReportReceived dispute={found} existing={!confirming} slaHours={open.slaHours} />
        <TransactionSummary tx={txq.transaction} />
      </>
    )
  } else if (confirming) {
    body = <ConfirmingCard onCheck={checkAgain} checking={open.isFetching} />
  } else {
    body = (
      <>
        <TransactionSummary tx={txq.transaction} />
        <Card className="!p-5 sm:!p-6">
          <ReportForm tx={txq.transaction} attachment={attachment} busy={report.isBusy} error={report.status === 'error' ? report.error : null} onSubmit={submit} />
        </Card>
      </>
    )
  }

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-3xl space-y-6">
        <HeaderWash />
        <Link to={reference ? detailPath(reference) : '/dashboard/transactions'} className="inline-flex items-center gap-1.5 text-sm font-bold text-royal hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {reference ? 'Back to transaction' : 'Back to transactions'}
        </Link>
        <PageHeader icon={Flag} title="Report a problem" subtitle="Tell us what went wrong and we will look into it." />
        {body}
        {reference && report.status !== 'success' && <ExpectationsCard slaHours={open.slaHours} />}
      </div>
    </DashboardLayout>
  )
}

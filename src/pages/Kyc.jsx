import { ShieldCheck } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, ErrorState, Skeleton } from '../components/ui/index.js'
import { useKycBlock } from '../features/dashboard/useDashboardData.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { formatNaira } from '../lib/money.js'

function Row({ label, value }) {
  if (value === null || value === undefined || value === '') return null
  return <div className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-3"><dt className="text-sm text-ink-500">{label}</dt><dd className="font-semibold">{value}</dd></div>
}

export default function Kyc() {
  usePageTitle('Verification status')
  const { kyc, isPending, isError, error, refetch, isFetching } = useKycBlock()
  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[960px] space-y-6">
        <HeaderWash />
        <PageHeader icon={ShieldCheck} title="Verification status" subtitle="Your current verification information from the backend." />
        <Card>
          {isPending ? <Skeleton className="h-36 w-full" aria-label="Loading verification status" /> : isError || !kyc ? (
            <ErrorState error={error} title="Couldn't load your verification status" onRetry={() => refetch()} retrying={isFetching} />
          ) : (
            <>
              <dl className="divide-y divide-slate-100">
                <Row label="Tier" value={kyc.tierName || (kyc.tier == null ? null : `Tier ${kyc.tier}`)} />
                <Row label="Status" value={kyc.status} />
                <Row label="Verification" value={kyc.verification} />
                <Row label="Daily limit" value={kyc.dailyLimitKobo == null ? null : formatNaira(kyc.dailyLimitKobo)} />
                <Row label="Maximum wallet balance" value={kyc.maxBalanceKobo == null ? null : formatNaira(kyc.maxBalanceKobo)} />
                <Row label="Per-transaction limit" value={!kyc.perTransactionKnown ? null : kyc.perTransactionKobo === null ? 'No per-transaction limit' : formatNaira(kyc.perTransactionKobo)} />
                <Row label="Daily outflow" value={kyc.dailyOutflowKobo == null ? null : formatNaira(kyc.dailyOutflowKobo)} />
                <Row label="Remaining daily limit" value={kyc.dailyRemainingKobo == null ? null : formatNaira(kyc.dailyRemainingKobo)} />
              </dl>
              {kyc.nextTier && (
                <div className="mt-4 rounded-xl bg-blue-50 p-4">
                  <h2 className="font-bold">{kyc.nextTier.name || (kyc.nextTier.tier == null ? 'Next tier' : `Next tier: ${kyc.nextTier.tier}`)}</h2>
                  {kyc.nextTier.status && <p className="mt-1 text-sm">Status: {kyc.nextTier.status}</p>}
                  {kyc.nextTier.limits?.dailyLimitKobo != null && <p className="mt-1 text-sm">Daily limit: {formatNaira(kyc.nextTier.limits.dailyLimitKobo)}</p>}
                  {kyc.nextTier.limits?.maxBalanceKobo != null && <p className="mt-1 text-sm">Maximum balance: {formatNaira(kyc.nextTier.limits.maxBalanceKobo)}</p>}
                </div>
              )}
              <div className="mt-5">
                <Button type="button" disabled aria-describedby="kyc-upgrade-note">Upgrade verification</Button>
                <p id="kyc-upgrade-note" className="mt-2 text-sm text-ink-500">Verification submissions are not available yet.</p>
              </div>
            </>
          )}
        </Card>
      </div>
    </DashboardLayout>
  )
}

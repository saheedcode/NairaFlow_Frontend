import { Link } from 'react-router-dom'
import { ArrowDownToLine, CircleCheck, Clock, FileText, Landmark, RefreshCw, Send, Store, Wallet } from 'lucide-react'
import { Card, CardTitle, Initials } from '../../components/dashboard/ui.jsx'
import { CopyButton, EmptyState, ErrorState, Skeleton, SkeletonRows, StatusPill, useToast } from '../../components/ui/index.js'
import { BusinessCard } from '../kyc/KycBlocks.jsx'
import { useKycHub } from '../kyc/useKycData.js'
import { useFundingAccount } from '../funding/useFundingData.js'
import { formatNaira } from '../../lib/money.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { initialsOf } from '../../lib/initials.js'
import { INCOMING_POLL_MS, isMissingEndpoint } from './adapters.js'
import { useIncomingFeed, useMerchantSummary, useStores } from './useMerchantData.js'

// Every block owns its own query, loading skeleton, empty state and error-with-Retry, so one failing endpoint never
// blanks the rest of the merchant dashboard. Figures are what the backend returned; nothing is added up here.

function StatTile({ icon: Icon, tint, label, value, testId, footer }) {
  return (
    <Card className="!p-4 sm:!p-5">
      <div className="flex items-start gap-3.5">
        <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${tint}`}><Icon className="h-7 w-7" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink-700">{label}</p>
          <p data-testid={testId} className="mt-0.5 break-words text-[1.35rem] font-extrabold leading-tight tracking-tight">{value}</p>
        </div>
      </div>
      {footer && <div className="mt-3 text-xs text-ink-500">{footer}</div>}
    </Card>
  )
}

function TileLoading() {
  return (
    <Card className="!p-4 sm:!p-5" aria-busy="true">
      <div className="flex items-start gap-3.5">
        <Skeleton className="h-14 w-14 shrink-0 rounded-2xl" />
        <div className="flex-1 space-y-2 pt-1"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-6 w-3/4" /></div>
      </div>
      <span className="sr-only" role="status">Loading…</span>
    </Card>
  )
}

// ---------- today's total ----------
export function TodayTile() {
  const { summary, isPending, isError, error, refetch, isFetching, unavailable } = useMerchantSummary()
  if (isPending) return <TileLoading />
  if (unavailable) {
    return <StatTile icon={ArrowDownToLine} tint="bg-emerald-100 text-brand-600" label="Received today" value="—" testId="today-total" footer="Today's total isn't available yet." />
  }
  if (isError || !summary) {
    return <Card className="!p-4 sm:!p-5"><ErrorState error={error} title="Couldn't load today's total" onRetry={refetch} retrying={isFetching} className="!py-2" /></Card>
  }
  const count = summary.todayCount
  return (
    <StatTile
      icon={ArrowDownToLine}
      tint="bg-emerald-100 text-brand-600"
      label="Received today"
      value={summary.todayTotalKobo === null ? '—' : formatNaira(summary.todayTotalKobo)}
      testId="today-total"
      footer={count === null ? null : `${count} payment${count === 1 ? '' : 's'} today`}
    />
  )
}

// ---------- stores count ----------
export function StoresTile() {
  const { stores, isPending, isError, error, refetch, isFetching, unavailable } = useStores()
  if (isPending) return <TileLoading />
  if (isError && !unavailable) {
    return <Card className="!p-4 sm:!p-5"><ErrorState error={error} title="Couldn't load your stores" onRetry={refetch} retrying={isFetching} className="!py-2" /></Card>
  }
  const active = stores.filter((s) => s.active).length
  return (
    <StatTile
      icon={Store}
      tint="bg-blue-100 text-blue-600"
      label="Stores"
      value={unavailable ? '—' : String(stores.length)}
      testId="stores-count"
      footer={
        <span className="flex flex-wrap items-center justify-between gap-x-2">
          <span>{unavailable ? 'Stores are not available yet.' : stores.length ? `${active} active` : 'No stores yet'}</span>
          <Link to="/dashboard/stores" className="font-bold text-royal hover:underline">Manage stores</Link>
        </span>
      }
    />
  )
}

// ---------- incoming transfers ----------
function ConfirmedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-brand-100 px-2.5 py-1 text-xs font-bold text-brand-700">
      <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" /> Confirmed
    </span>
  )
}

export function IncomingFeed({ storeId = '' }) {
  const feed = useIncomingFeed({ storeId })
  const { rows, latestNew, isPending, isError, error, refetch, isFetching, unavailable } = feed
  const announce = latestNew[0]
    ? `New payment${latestNew.length > 1 ? 's' : ''}: ${latestNew[0].amountKobo === null ? '' : formatNaira(latestNew[0].amountKobo)}${latestNew[0].senderName ? ` from ${latestNew[0].senderName}` : ''}`
    : ''

  return (
    <Card id="incoming" aria-labelledby="incoming-title">
      <CardTitle
        icon={ArrowDownToLine}
        action={
          <button type="button" onClick={() => refetch()} aria-label="Refresh incoming transfers" className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-royal hover:bg-blue-50">
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" /> Refresh
          </button>
        }
      >
        <span id="incoming-title">Incoming transfers</span>
      </CardTitle>
      {!unavailable && !isError && (
        <p className="mt-1 flex items-center gap-2 text-xs text-ink-500">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-brand-500" /> Live: updates every {INCOMING_POLL_MS / 1000} seconds
        </p>
      )}
      <p role="status" className="sr-only" data-testid="incoming-announcer">{announce}</p>

      {isPending ? (
        <SkeletonRows rows={4} className="mt-4" />
      ) : unavailable ? (
        <EmptyState icon={ArrowDownToLine} title="Incoming transfers aren't available yet" description="Payments you receive will still reach your account and appear in your transactions." action={<Link to="/dashboard/transactions" className="btn-outline">View transactions</Link>} />
      ) : isError && rows.length === 0 ? (
        <ErrorState error={error} title="Couldn't load incoming transfers" onRetry={refetch} retrying={isFetching} className="!py-6" />
      ) : rows.length === 0 ? (
        <EmptyState icon={ArrowDownToLine} title="No incoming transfers yet" description="Payments sent to your account number show up here as soon as they arrive." />
      ) : (
        <>
          {isError && <p role="alert" className="mt-3 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">We couldn't refresh this list. Showing what we last loaded.</p>}
          <ul className="mt-3 divide-y divide-slate-100">
            {rows.map((r, i) => (
              <li key={r.key} data-testid="incoming-row" className="flex items-center gap-4 py-3.5">
                <Initials text={initialsOf(r.senderName)} i={i} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.senderName || 'Unknown sender'}</span>
                  <span className="block truncate text-sm text-ink-500">{[r.storeName, r.createdAt ? formatLagosDateTime(r.createdAt) : ''].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="whitespace-nowrap text-base font-extrabold text-brand-600">{r.amountKobo === null ? '—' : `+${formatNaira(r.amountKobo)}`}</span>
                  {r.confirmed ? <ConfirmedBadge /> : r.status ? <StatusPill status={r.status} /> : null}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-right text-sm"><Link to="/dashboard/transactions" className="font-bold text-royal hover:underline">View all transactions</Link></p>
        </>
      )}
    </Card>
  )
}

// ---------- virtual accounts ----------
export function VirtualAccountsCard({ frozen = false }) {
  const toast = useToast()
  const { account, isPending, isError, error, refetch, isFetching } = useFundingAccount()
  const unavailable = isMissingEndpoint(error)
  return (
    <Card aria-labelledby="accounts-title">
      <CardTitle icon={Landmark} action={<Link to="/dashboard/virtual" className="text-sm font-bold text-royal hover:underline">Details</Link>}>
        <span id="accounts-title">Your account numbers</span>
      </CardTitle>
      {isPending ? (
        <div className="mt-4 space-y-3" aria-busy="true"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /><span className="sr-only" role="status">Loading…</span></div>
      ) : unavailable ? (
        <p className="mt-3 text-sm text-ink-500">Your account number isn't available yet.</p>
      ) : isError && !account ? (
        <ErrorState error={error} title="Couldn't load your account numbers" onRetry={refetch} retrying={isFetching} className="!py-6" />
      ) : frozen ? (
        <p className="mt-3 text-sm text-ink-500">Account numbers are hidden while your wallet is frozen.</p>
      ) : account?.state === 'pending' ? (
        <p data-testid="accounts-pending" role="status" className="mt-3 text-sm text-ink-700">Your account number is being prepared. It will appear here automatically.</p>
      ) : !account || account.state === 'unavailable' || account.accounts.length === 0 ? (
        <p className="mt-3 text-sm text-ink-500">{account?.reason || "Your account number isn't available right now."}</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {account.accounts.map((a) => (
            <li key={a.id} className="py-3">
              {a.label && <p className="text-xs font-bold uppercase tracking-wide text-ink-500">{a.label}</p>}
              <div className="flex items-center justify-between gap-2">
                <p className="text-lg font-extrabold tracking-wide" data-testid="merchant-account-number">{a.number}</p>
                <CopyButton value={a.number} label="Copy account number" onResult={(ok) => (ok ? toast.success('Account number copied') : toast.error('Could not copy. Select the number and copy it manually.'))} />
              </div>
              <p className="text-sm text-ink-700">{[a.bankName, a.accountName].filter(Boolean).join(' · ')}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ---------- business verification ----------
export function BusinessVerification() {
  const { hub, isPending, isError, error, refetch, isFetching } = useKycHub()
  if (isPending) {
    return <Card aria-busy="true"><Skeleton className="h-5 w-2/3" /><Skeleton className="mt-3 h-4 w-full" /><span className="sr-only" role="status">Loading…</span></Card>
  }
  if (isError || !hub) {
    return <Card><ErrorState error={error} title="Couldn't load business verification" onRetry={refetch} retrying={isFetching} className="!py-6" /></Card>
  }
  return <BusinessCard business={hub.business} />
}

// ---------- quick links ----------
export function MerchantQuickLinks({ frozen = false }) {
  const links = [
    { label: 'Manage stores', icon: Store, to: '/dashboard/stores' },
    { label: 'All transactions', icon: Clock, to: '/dashboard/transactions' },
    { label: 'Account details', icon: Landmark, to: '/dashboard/virtual' },
    ...(frozen ? [] : [{ label: 'Send money', icon: Send, to: '/dashboard/send' }, { label: 'Pay bills', icon: FileText, to: '/dashboard/bills' }]),
  ]
  return (
    <Card aria-labelledby="quick-title">
      <CardTitle icon={Wallet}><span id="quick-title">Quick links</span></CardTitle>
      <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {links.map(({ label, icon: Icon, to }) => (
          <li key={to}>
            <Link to={to} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-bold text-ink-700 hover:bg-blue-50">
              <Icon className="h-5 w-5 text-royal" aria-hidden="true" /> {label}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

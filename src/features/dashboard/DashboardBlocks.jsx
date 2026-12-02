import { Link } from 'react-router-dom'
import { ArrowDownToLine, ArrowLeftRight, BarChart3, Bookmark, Clock, Eye, EyeOff, FileText, Gauge, Landmark, Plus, ScrollText, Send, ShieldCheck, ShoppingBag, Snowflake, Users, Wallet, Zap } from 'lucide-react'
import { Card, CardTitle, naira } from '../../components/dashboard/ui.jsx'
import { OverviewChart, Sparkline } from '../../components/dashboard/Charts.jsx'
import { EmptyState, ErrorState, Skeleton, SkeletonRows, StatusPill } from '../../components/ui/index.js'
import { formatNaira } from '../../lib/money.js'
import { formatLagosDateTime, formatRelative, shortDayLabel } from '../../lib/dates.js'
import { isFeatureOn, FEATURE_INFO } from '../../lib/features.js'
import { statusLabel } from '../../lib/statuses.js'
import { iconFor, usagePercent } from './adapters.js'
import { useBalanceHidden, useKycBlock, useOverview, useRecentTransactions, useWalletBlock } from './useDashboardData.js'

// ---------- wallet not active ----------
/** Shown whenever wallet.status is not "active". `status` is the backend's word ("frozen", "suspended"...), shown as plain text. */
export function FrozenBanner({ status = 'frozen' }) {
  const word = String(status || 'frozen').replace(/_/g, ' ').toLowerCase()
  return (
    <div role="alert" data-testid="frozen-banner" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900">
      <Snowflake className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="text-sm">
        <p className="font-extrabold">Your wallet is {word}</p>
        <p className="mt-0.5">You can't send money from this wallet until it is active again. Your money is safe. <Link to="/dashboard/help" className="font-bold underline">Contact support</Link> to resolve this.</p>
      </div>
    </div>
  )
}

// ---------- stat tiles ----------
function Tile({ icon: Icon, tint, label, children, footer }) {
  return (
    <Card className="!p-4 sm:!p-5">
      <div className="flex items-start gap-3.5">
        <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${tint}`}><Icon className="h-7 w-7" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink-700">{label}</p>
          {children}
        </div>
      </div>
      {footer && <div className="mt-3">{footer}</div>}
    </Card>
  )
}

const BigValue = ({ children, className = '' }) => (
  <p className={`mt-0.5 flex items-center gap-2 text-[1.35rem] font-extrabold leading-tight tracking-tight ${className}`}>{children}</p>
)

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

export function BalanceTile() {
  const { wallet, isLoading, isError, error, refetch, isFetching } = useWalletBlock()
  const [hidden, toggle] = useBalanceHidden()
  if (isLoading) return <TileLoading />
  if (isError || !wallet) {
    return (
      <Card className="!p-4 sm:!p-5"><ErrorState error={error} title="Couldn't load your balance" onRetry={refetch} retrying={isFetching} className="!py-2" /></Card>
    )
  }
  return (
    <Tile
      icon={Wallet}
      tint="bg-brand-100 text-brand-600"
      label="Wallet balance"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-xs text-ink-500">
          <span data-testid="wallet-currency">{wallet.currency}</span>
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <button type="button" disabled aria-describedby="add-money-note" className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-ink-500 opacity-70">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add money <span className="rounded-full bg-slate-200 px-1.5 text-[0.65rem] uppercase">Soon</span>
            </button>
            <span id="add-money-note" className="sr-only">{FEATURE_INFO.funding.reason}</span>
          </span>
        </div>
      }
    >
      <BigValue>
        <span data-testid="balance-value">{hidden ? '₦ ••••••' : formatNaira(wallet.balanceKobo)}</span>
        {hidden && <span className="sr-only">Balance hidden</span>}
        <button type="button" onClick={toggle} aria-pressed={hidden} aria-label={hidden ? 'Show balance' : 'Hide balance'} className="rounded-lg p-1 text-ink-500 hover:bg-slate-100">
          {hidden ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </BigValue>
      {!wallet.active && <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-xs font-bold capitalize text-red-700" data-testid="wallet-status"><Snowflake className="h-3 w-3" aria-hidden="true" /> {wallet.status.replace(/_/g, ' ')}</span>}
    </Tile>
  )
}

/** Received / Sent / Transactions for the last 30 days, from the shared overview query. */
export function ActivityTiles() {
  const { overview, partial, total, isLoading, isError, error, refetch, isFetching } = useOverview()
  if (isLoading) return <><TileLoading /><TileLoading /><TileLoading /></>
  if (isError || !overview) {
    return (
      <div className="sm:col-span-2 xl:col-span-3">
        <Card className="!p-4 sm:!p-5"><ErrorState error={error} title="Couldn't load your recent activity" onRetry={refetch} retrying={isFetching} className="!py-2" /></Card>
      </div>
    )
  }
  const note = partial ? 'latest activity' : 'last 30 days'
  const spark = (key) => {
    const series = overview.days.map((d) => d[key])
    return series.length >= 2 && series.some((v) => v > 0) ? series : null
  }
  const footer = (data, color) => (
    <div className="flex items-end justify-between gap-2">
      <p className="text-xs text-ink-500">{note}</p>
      {data && <Sparkline data={data} color={color} className="h-9 w-24 shrink-0" />}
    </div>
  )
  return (
    <>
      <Tile icon={ArrowDownToLine} tint="bg-violet-100 text-violet-600" label="Total received" footer={footer(spark('income'), '#7c3aed')}>
        <BigValue><span data-testid="total-received">{formatNaira(overview.totals.inKobo)}</span></BigValue>
      </Tile>
      <Tile icon={Send} tint="bg-blue-100 text-blue-600" label="Total sent" footer={footer(spark('spent'), '#2563eb')}>
        <BigValue><span data-testid="total-sent">{formatNaira(overview.totals.outKobo)}</span></BigValue>
      </Tile>
      <Tile icon={ShoppingBag} tint="bg-orange-100 text-orange-500" label="Transactions" footer={footer(null)}>
        <BigValue><span data-testid="total-count">{total}</span></BigValue>
      </Tile>
    </>
  )
}

// ---------- limits ----------
function LimitRow({ label, kobo, children }) {
  if ((kobo === null || kobo === undefined) && !children) return null
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="text-sm text-ink-500">{label}</dt>
      <dd className="text-right font-extrabold">{children ?? formatNaira(kobo)}</dd>
    </div>
  )
}

/** Today's usage and the wallet's limits, all from wallet/ (kobo). The bar is display only; the backend enforces limits. */
export function LimitsCard() {
  const { wallet, isLoading, isError, error, refetch, isFetching } = useWalletBlock()
  const limits = wallet?.limits || null
  const percent = usagePercent(wallet?.dailyOutflowKobo, limits?.dailyLimitKobo)
  return (
    <Card id="limits" aria-labelledby="limits-title">
      <CardTitle icon={Gauge}><span id="limits-title">Limits</span></CardTitle>
      {isLoading ? (
        <div className="mt-4 space-y-3" aria-busy="true"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-3 w-full" /><Skeleton className="h-5 w-1/2" /><span className="sr-only" role="status">Loading…</span></div>
      ) : isError || !wallet ? (
        <ErrorState error={error} title="Couldn't load your limits" onRetry={refetch} retrying={isFetching} className="!py-6" />
      ) : !limits && wallet.dailyOutflowKobo === null && wallet.remainingDailyKobo === null ? (
        <p className="mt-3 text-sm text-ink-500">Limits are not available right now.</p>
      ) : (
        <>
          {percent !== null && (
            <div className="mt-4">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-ink-500">Sent today</span>
                <span className="font-bold text-ink-700" data-testid="limit-used">{formatNaira(wallet.dailyOutflowKobo)} of {formatNaira(limits.dailyLimitKobo)}</span>
              </div>
              <div role="progressbar" aria-label="Daily limit used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${percent}% of your daily limit used`} className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${percent >= 90 ? 'bg-amber-500' : 'bg-brand-500'}`} style={{ width: `${percent}%` }} />
              </div>
            </div>
          )}
          <dl className="mt-2 divide-y divide-slate-100">
            {percent === null && <LimitRow label="Sent today" kobo={wallet.dailyOutflowKobo} />}
            <LimitRow label="Remaining today" kobo={wallet.remainingDailyKobo} />
            <LimitRow label="Daily limit" kobo={limits?.dailyLimitKobo} />
            <LimitRow label="Max wallet balance" kobo={limits?.maxBalanceKobo} />
            {limits?.perTransactionKnown && (
              <LimitRow label="Per transaction" kobo={limits.perTransactionKobo}>
                {limits.perTransactionKobo === null ? <span className="font-semibold text-ink-700">No per-transaction limit</span> : undefined}
              </LimitRow>
            )}
          </dl>
        </>
      )}
    </Card>
  )
}

// ---------- KYC tier ----------
const tierLabel = (kyc) => (kyc.tierName ? `${kyc.tierName}` : kyc.tier != null ? `Tier ${kyc.tier}` : '')

export function KycCard() {
  const { kyc, isLoading, isError, error, refetch, isFetching } = useKycBlock()
  const next = kyc?.nextTier || null
  const nextTitle = next ? (next.name || (next.tier != null ? `Tier ${next.tier}` : '')) : ''
  return (
    <Card id="kyc" aria-labelledby="kyc-title">
      <CardTitle icon={ShieldCheck} action={kyc?.tier != null ? <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-bold text-brand-700">Tier {kyc.tier}</span> : null}>
        <span id="kyc-title">Verification</span>
      </CardTitle>
      {isLoading ? (
        <div className="mt-4 space-y-3" aria-busy="true"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /><span className="sr-only" role="status">Loading…</span></div>
      ) : isError || !kyc ? (
        <ErrorState error={error} title="Couldn't load your verification status" onRetry={refetch} retrying={isFetching} className="!py-6" />
      ) : (
        <>
          <dl className="mt-2 divide-y divide-slate-100">
            {tierLabel(kyc) && <LimitRow label="Current tier">{tierLabel(kyc)}</LimitRow>}
            {kyc.status && <LimitRow label="Status">{statusLabel(kyc.status)}</LimitRow>}
            {kyc.verification && <LimitRow label="Verification">{statusLabel(kyc.verification)}</LimitRow>}
          </dl>
          {next ? (
            <div className="mt-3 rounded-2xl bg-blue-50 p-4" data-testid="next-tier">
              <p className="text-sm font-bold text-royal-900">{nextTitle ? `Next tier: ${nextTitle}` : 'A higher tier is available'}</p>
              {next.status && <p className="mt-0.5 text-sm text-ink-700">Status: {statusLabel(next.status)}</p>}
              {next.limits && (
                <dl className="mt-1 divide-y divide-blue-100">
                  <LimitRow label="Daily limit" kobo={next.limits.dailyLimitKobo} />
                  <LimitRow label="Max wallet balance" kobo={next.limits.maxBalanceKobo} />
                  <LimitRow label="Per transaction" kobo={next.limits.perTransactionKobo} />
                </dl>
              )}
              <Link to="/dashboard/kyc" className="mt-3 inline-block text-sm font-bold text-royal hover:underline">View verification details</Link>
            </div>
          ) : (
            kyc.tier != null && <p className="mt-3 text-sm text-ink-500">You're on the highest verification tier.</p>
          )}
        </>
      )}
    </Card>
  )
}

// ---------- quick actions ----------
// `feature` decides whether an action is live; `money` actions are also blocked while the wallet is not active.
const ACTIONS = [
  { label: 'Withdraw to bank', icon: Landmark, to: '/dashboard/send', feature: 'bankWithdrawals', money: true, tint: 'from-blue-50 to-blue-100/60 text-blue-600' },
  { label: 'Statement', icon: ScrollText, to: '/dashboard/statement', feature: 'statement', tint: 'from-emerald-50 to-emerald-100/60 text-brand-600' },
  { label: 'Transactions', icon: ArrowLeftRight, to: '/dashboard/transactions', feature: 'transactions', tint: 'from-violet-50 to-violet-100/60 text-violet-600' },
  { label: 'Send to Naira user', icon: Users, to: '/dashboard/send', feature: 'walletTransfer', money: true, tint: 'from-blue-50 to-blue-100/60 text-blue-600' },
  { label: 'Add money', icon: Plus, to: '/dashboard/virtual', feature: 'funding', money: true, tint: 'from-emerald-50 to-emerald-100/60 text-brand-600' },
  { label: 'Airtime', icon: Bookmark, to: '/dashboard/airtime', feature: 'airtime', money: true, tint: 'from-emerald-50 to-emerald-100/60 text-brand-600' },
  { label: 'Pay bills', icon: FileText, to: '/dashboard/bills', feature: 'bills', money: true, tint: 'from-violet-50 to-violet-100/60 text-violet-600' },
]

export function QuickActions({ frozen }) {
  return (
    <Card id="quick">
      <CardTitle icon={Zap}>Quick actions</CardTitle>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {ACTIONS.map(({ label, icon: Icon, to, feature, money, tint }) => {
          const soon = !isFeatureOn(feature)
          const blocked = !soon && money && frozen
          const [bg, iconTint] = [tint.split(' ').slice(0, 2).join(' '), tint.split(' ').slice(2).join(' ')]
          const inner = (
            <>
              <span className={`grid h-12 w-12 place-items-center rounded-full bg-white shadow-sm ${iconTint}`}><Icon className="h-6 w-6" aria-hidden="true" /></span>
              <span className="text-sm font-bold text-ink-700">{label}</span>
              {soon && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-wide text-ink-700">Soon</span>}
            </>
          )
          if (soon) {
            return <div key={label} aria-disabled="true" title={FEATURE_INFO[feature]?.reason} className={`flex cursor-not-allowed flex-col items-center gap-2 rounded-2xl bg-gradient-to-b p-4 text-center opacity-60 ${bg}`}>{inner}<span className="sr-only">{FEATURE_INFO[feature]?.reason}</span></div>
          }
          return blocked ? (
            <div key={label} aria-disabled="true" aria-describedby="frozen-note" className={`flex cursor-not-allowed flex-col items-center gap-2.5 rounded-2xl bg-gradient-to-b p-4 text-center opacity-50 ${bg}`}>{inner}</div>
          ) : (
            <Link key={label} to={to} className={`group flex flex-col items-center gap-2.5 rounded-2xl bg-gradient-to-b p-4 text-center transition hover:-translate-y-0.5 hover:shadow-soft ${bg}`}>{inner}</Link>
          )
        })}
      </div>
      {frozen && <p id="frozen-note" className="mt-3 text-sm text-ink-500">Sending money is unavailable while your wallet is not active.</p>}
    </Card>
  )
}

// ---------- recent transactions ----------
const TXN_TINT = { in: 'bg-emerald-100 text-brand-600', out: 'bg-blue-100 text-blue-600', null: 'bg-slate-100 text-ink-700' }

export function RecentTransactions() {
  const { transactions, isLoading, isError, error, refetch, isFetching } = useRecentTransactions()
  return (
    <Card id="transactions">
      <CardTitle icon={Clock} action={<Link to="/dashboard/transactions" className="text-sm font-bold text-royal hover:underline">View all</Link>}>Recent transactions</CardTitle>
      {isLoading ? (
        <SkeletonRows rows={3} className="mt-4" />
      ) : isError ? (
        <ErrorState error={error} title="Couldn't load transactions" onRetry={refetch} retrying={isFetching} className="!py-6" />
      ) : transactions.length === 0 ? (
        <EmptyState icon={Clock} title="No transactions yet" description="Your wallet activity will show up here." />
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {transactions.map((tx) => {
            const Icon = iconFor(tx)
            const sign = tx.direction === 'in' ? '+' : tx.direction === 'out' ? '-' : ''
            const reversed = tx.status === 'reversed'
            return (
              <li key={tx.key} className="flex items-center gap-4 py-3.5">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${TXN_TINT[tx.direction]}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{tx.title}</span>
                  <time dateTime={tx.createdAt || undefined} title={formatLagosDateTime(tx.createdAt)} className="block text-sm text-ink-500">{formatRelative(tx.createdAt)}</time>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className={`whitespace-nowrap text-base font-extrabold ${reversed ? 'text-ink-500 line-through' : tx.direction === 'in' ? 'text-brand-600' : 'text-ink'}`}>
                    {sign}{tx.amountKobo === null ? '—' : naira(tx.amountKobo, 2)}
                  </span>
                  <StatusPill status={tx.status} />
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

// ---------- chart ----------
/**
 * Hidden when there is nothing real to plot. A failure is NOT "no data": it shows an error with Retry.
 * When the backend has more rows than one page, the chart only covers the days those rows span and says so.
 */
export function OverviewCard() {
  const { overview, partial, isLoading, isError, error, refetch, isFetching } = useOverview()
  if (!isLoading && !isError && !overview?.hasChart) return null
  const covered = overview?.covered
  return (
    <Card>
      <CardTitle icon={BarChart3} action={<span className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold">{partial ? 'Latest activity' : 'Last 30 days'}</span>}>Account overview</CardTitle>
      {isLoading ? (
        <div className="mt-4" aria-busy="true"><Skeleton className="h-64 w-full" /><span className="sr-only" role="status">Loading…</span></div>
      ) : isError ? (
        <ErrorState error={error} title="Couldn't load your overview" onRetry={refetch} retrying={isFetching} className="!py-8" />
      ) : (
        <>
          <div className="mt-2 flex justify-end gap-5 text-sm font-medium text-ink-700">
            <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-brand-500" /> Income</span>
            <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Spent</span>
          </div>
          <div className="-mx-2 overflow-x-auto px-2 pb-1"><div className="min-w-[520px]"><OverviewChart data={overview.days} caption={partial ? 'Income and spending for your latest activity' : undefined} /></div></div>
          {partial && covered && (
            <p className="mt-1 text-xs text-ink-500" data-testid="overview-partial">Showing latest activity ({shortDayLabel(covered.from)} to {shortDayLabel(covered.to)}). You have more transactions than fit on one page, so older days are not included.</p>
          )}
        </>
      )}
    </Card>
  )
}

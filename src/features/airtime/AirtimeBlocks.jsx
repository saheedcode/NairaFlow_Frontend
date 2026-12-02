import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, CircleCheck, Clock, History, Loader2, Printer, RotateCcw, Search, Share2, ShieldCheck, Smartphone, TriangleAlert } from 'lucide-react'
import { Card, CardTitle } from '../../components/dashboard/ui.jsx'
import { Button, CopyButton, EmptyState, ErrorState, Modal, Skeleton, SkeletonRows, StatusPill, useToast } from '../../components/ui/index.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { formatNaira } from '../../lib/money.js'
import { reportProblemPath } from '../disputes/adapters.js'
import { Banner, ErrorWithAction } from '../send/SendBlocks.jsx'
import { balanceAfter, exceedsBalance } from '../send/adapters.js'
import { SIZE_FILTERS, filterPlans, maskPhone, toLocalPhone } from './adapters.js'

/** Wordmark chips in each network's colours (swap for licensed logo assets, or the catalog's `logo_url`). */
export function NetworkMark({ id, name, logoUrl, className = '' }) {
  const base = 'font-black leading-none tracking-tight'
  if (logoUrl) return <img src={logoUrl} alt="" className={`h-9 w-auto max-w-[5rem] object-contain ${className}`} loading="lazy" />
  switch (id) {
    case 'mtn':
      return <span className={`grid place-items-center rounded-full bg-[#ffcc00] px-3 py-1.5 text-sm text-[#1b1b1b] ${base} ${className}`}>MTN</span>
    case 'airtel':
      return <span className={`text-lg text-[#e4002b] ${base} ${className}`}>airtel</span>
    case 'glo':
      return <span className={`grid h-9 w-9 place-items-center rounded-full bg-[#2fa84f] text-sm text-white ${base} ${className}`}>glo</span>
    case '9mobile':
      return <span className={`text-base text-[#0a7a3d] ${base} ${className}`}>9<span className="text-[10px] font-bold">mobile</span></span>
    default:
      return <span className={`text-base text-royal-900 ${base} ${className}`}>{name || id}</span>
  }
}

// ---------- network picker ----------
export function NetworkPicker({ networks, value, onChange, disabled }) {
  return (
    <div role="radiogroup" aria-label="Network" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {networks.map(({ id, name, logoUrl }) => {
        const on = id === value
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={name}
            disabled={disabled}
            onClick={() => onChange(id)}
            className={`relative flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border bg-white px-2 transition disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'border-brand-500 ring-2 ring-brand-500/25' : 'border-slate-200 hover:bg-slate-50'}`}
          >
            <span className="flex h-9 items-center"><NetworkMark id={id} name={name} logoUrl={logoUrl} /></span>
            <span className="text-sm font-semibold text-ink-700">{name}</span>
            {on && <span className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" /></span>}
          </button>
        )
      })}
    </div>
  )
}

export function NetworkPickerSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" aria-busy="true" aria-label="Loading networks">
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}
    </div>
  )
}

// ---------- data plans ----------
export function PlansCard({ catalog, network, plans, selectedCode, onSelect, disabled }) {
  const [query, setQuery] = useState('')
  const [size, setSize] = useState('all')
  const shown = filterPlans(plans, { query, size })
  return (
    <Card className="!p-5">
      <CardTitle icon={Smartphone}>{network ? `${network.name} data plans` : 'Data plans'}</CardTitle>
      {catalog.isLoading ? (
        <SkeletonRows rows={4} className="mt-4" />
      ) : catalog.isError ? (
        <ErrorState error={catalog.error} title="Couldn't load data plans" onRetry={() => catalog.refetch()} retrying={catalog.isFetching} />
      ) : !network || plans.length === 0 ? (
        <EmptyState icon={Smartphone} title="No data plans available" description={network ? `${network.name} data plans aren't available right now. You can still buy airtime.` : 'Choose a network to see its plans.'} />
      ) : (
        <>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-[1fr_auto]">
            <label className="field">
              <Search className="h-4 w-4 shrink-0 text-royal" aria-hidden="true" />
              <span className="sr-only">Search plans</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search plans, e.g. 2GB" autoComplete="off" />
            </label>
            <div role="group" aria-label="Plan size" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {SIZE_FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={size === f.id} onClick={() => setSize(f.id)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold transition ${size === f.id ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-glow' : 'bg-slate-100 text-ink-700 hover:bg-slate-200'}`}>
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="mt-6 text-center text-sm text-ink-500">No plans match your search.</p>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="plan-list">
              {shown.map((p) => {
                const on = p.code === selectedCode
                return (
                  <li key={p.code} className={`flex flex-col items-center rounded-2xl border p-3 text-center ${on ? 'border-brand-500 bg-brand-50' : 'border-brand-100 bg-gradient-to-b from-white to-brand-50/70'}`}>
                    <span className="text-lg font-extrabold leading-tight">{p.label}</span>
                    {p.validity && <span className="text-xs text-ink-500">{p.validity}</span>}
                    <span className="mt-0.5 text-lg font-extrabold leading-tight">{formatNaira(p.priceKobo)}</span>
                    <button type="button" disabled={disabled} aria-pressed={on} aria-label={`${on ? 'Selected' : 'Select'} ${p.label} for ${formatNaira(p.priceKobo)}`} onClick={() => onSelect(p)}
                      className="mt-2.5 w-full rounded-full bg-gradient-to-b from-brand-500 to-brand-600 py-1.5 text-sm font-bold text-white shadow-glow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
                      {on ? 'Selected' : 'Select'}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </Card>
  )
}

// ---------- recents ----------
export function RecentCard({ data }) {
  const { isLoading, isError, error, refetch, isFetching, recents } = data
  return (
    <Card className="!p-5">
      <CardTitle icon={History} action={<Link to="/dashboard/transactions" className="text-sm font-bold text-royal hover:underline">View all</Link>}>Recent purchases</CardTitle>
      {isLoading ? (
        <SkeletonRows rows={3} className="mt-3" />
      ) : isError ? (
        <ErrorState error={error} title="Couldn't load recent purchases" onRetry={() => refetch()} retrying={isFetching} className="!py-6" />
      ) : recents.length === 0 ? (
        <EmptyState icon={Smartphone} title="No purchases yet" description="Your airtime and data purchases will show up here." className="!py-6" />
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {recents.map((r) => (
            <li key={r.key} className="flex items-center gap-3.5 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-600"><Smartphone className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{r.title}</span>
                <span className="block truncate text-xs text-ink-500">{[r.phone && maskPhone(r.phone), formatLagosDateTime(r.createdAt)].filter(Boolean).join(' • ')}</span>
              </span>
              <span className="flex flex-col items-end gap-1">
                <span className="text-sm font-extrabold text-brand-600">{r.amountKobo === null ? '—' : formatNaira(r.amountKobo)}</span>
                {r.status && <StatusPill status={r.status} />}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ---------- confirmation ----------
function Row({ label, children, strong, testId }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="text-ink-500">{label}</dt>
      <dd data-testid={testId} className={`min-w-0 text-right ${strong ? 'text-base font-extrabold text-royal-900' : 'font-bold'}`}>{children}</dd>
    </div>
  )
}

/** Review before paying. The price is the catalog price; the backend charges and confirms the real total. */
export function PurchaseConfirmModal({ open, summary, balanceKobo, error, busy, onConfirm, onCancel }) {
  if (!summary) return null
  const short = exceedsBalance(balanceKobo, summary.amountKobo)
  const after = balanceAfter(balanceKobo, summary.amountKobo)
  return (
    <Modal
      open={open}
      onClose={onCancel}
      dismissible={!busy}
      role="alertdialog"
      title="Confirm purchase"
      description="Check the number carefully. Airtime and data can't be taken back once delivered."
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button onClick={onConfirm} loading={busy} loadingText="Buying…" disabled={short}>Confirm &amp; pay</Button>
        </>
      }
    >
      <dl className="divide-y divide-slate-100">
        <Row label="Network">{summary.networkName}</Row>
        <Row label="Phone number" testId="c-phone">{summary.phone}</Row>
        <Row label={summary.kind === 'data' ? 'Data plan' : 'Service'} testId="c-item">{summary.kind === 'data' ? `${summary.planLabel}${summary.validity ? ` (${summary.validity})` : ''}` : 'Airtime'}</Row>
        <Row label="Total" strong testId="c-total">{formatNaira(summary.amountKobo)}</Row>
        <Row label="Wallet balance" testId="c-balance">{balanceKobo === null || balanceKobo === undefined ? '—' : formatNaira(balanceKobo)}</Row>
        <Row label="Balance after" testId="c-after">{after === null ? '—' : formatNaira(after)}</Row>
      </dl>
      <p className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" /> If the network can't deliver, you're refunded automatically.</p>
      {short && <ErrorWithAction className="mt-3" error={{ code: 'insufficient_funds', message: '' }} />}
      {error && <ErrorWithAction className="mt-3" error={error} />}
    </Modal>
  )
}

// ---------- result ----------
function ReceiptRow({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="text-ink-500">{label}</dt>
      <dd className="min-w-0 break-all text-right font-bold">{children}</dd>
    </div>
  )
}

export function PurchaseReceipt({ tx, onAgain }) {
  const toast = useToast()
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const what = tx.kind === 'data' ? tx.planLabel || 'Data' : 'Airtime'
  async function share() {
    const text = `NairaFlow ${what} ${tx.networkName}: ${tx.amountKobo === null ? '' : formatNaira(tx.amountKobo)} to ${maskPhone(tx.phone)} (ref ${tx.reference})`
    try {
      await navigator.share({ title: 'NairaFlow receipt', text })
    } catch (e) {
      if (e?.name !== 'AbortError') toast.error("Couldn't open the share sheet. Use Copy instead.")
    }
  }
  return (
    <div className="flex flex-col items-center py-4 text-center" data-testid="result-success">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-brand-100 text-brand-600"><CircleCheck className="h-9 w-9" aria-hidden="true" /></span>
      <h2 className="mt-4 text-2xl font-extrabold text-royal-900">{tx.kind === 'data' ? 'Data delivered' : 'Airtime sent'}</h2>
      <p className="mt-1 text-sm text-ink-500">Confirmed by NairaFlow. Keep this receipt for your records.</p>
      <section id="receipt" aria-label="Purchase receipt" className="mt-6 w-full max-w-md rounded-2xl bg-slate-50 p-4 text-left ring-1 ring-slate-100">
        <dl className="divide-y divide-slate-200/70">
          <ReceiptRow label="Reference"><span data-testid="receipt-reference">{tx.reference || '—'}</span></ReceiptRow>
          <ReceiptRow label="Network">{tx.networkName || '—'}</ReceiptRow>
          <ReceiptRow label="Phone number">{toLocalPhone(tx.phone) || tx.phone || '—'}</ReceiptRow>
          <ReceiptRow label={tx.kind === 'data' ? 'Data plan' : 'Service'}>{what}</ReceiptRow>
          <ReceiptRow label="Amount">{tx.amountKobo === null ? '—' : formatNaira(tx.amountKobo)}</ReceiptRow>
          {tx.feeKobo !== null && tx.feeKobo > 0 && <ReceiptRow label="Fee">{formatNaira(tx.feeKobo)}</ReceiptRow>}
          {tx.totalKobo !== null && <ReceiptRow label="Total debited">{formatNaira(tx.totalKobo)}</ReceiptRow>}
          <ReceiptRow label="Date">{formatLagosDateTime(tx.createdAt) || '—'}</ReceiptRow>
          <ReceiptRow label="Status"><StatusPill status="successful" /></ReceiptRow>
        </dl>
      </section>
      <div className="no-print mt-5 flex flex-wrap items-center justify-center gap-2">
        <CopyButton value={tx.reference} label="Copy reference" className="!bg-blue-50" onResult={(ok) => (ok ? toast.success('Reference copied') : toast.error("Couldn't copy the reference."))} />
        {canShare && <Button variant="ghost" onClick={share} className="!px-3 !py-1.5 text-xs"><Share2 className="h-4 w-4" aria-hidden="true" /> Share</Button>}
        <Button variant="ghost" onClick={() => window.print()} className="!px-3 !py-1.5 text-xs"><Printer className="h-4 w-4" aria-hidden="true" /> Print</Button>
      </div>
      <div className="no-print mt-4 flex flex-wrap justify-center gap-3">
        <Button onClick={onAgain}><Smartphone className="h-4 w-4" aria-hidden="true" /> Buy again</Button>
        <Link to="/dashboard/transactions" className="btn-outline">View transactions</Link>
      </div>
    </div>
  )
}

/**
 * What the user sees after Confirm. Status is ONLY what the backend reported: `confirming` (outcome unknown) is not
 * "failed", and neither is a slow poll. Retrying uses the same Idempotency-Key, so nothing is ever delivered twice.
 */
export function PurchaseResultView({ phase, tx, polling, onCheckAgain, onAgain, onRestartPolling }) {
  if (phase === 'confirming') {
    return (
      <div data-testid="result-confirming">
        <Banner tone="amber" icon={Loader2} spin title="Confirming your purchase">
          <p>We couldn't get an answer from the server yet, so we're checking. <strong>Please don't buy again</strong>; you will not be charged twice.</p>
        </Banner>
        <div className="flex justify-center"><Button variant="outline" onClick={onCheckAgain}>Check again</Button></div>
      </div>
    )
  }
  const status = tx?.status
  if (status === 'successful') return <PurchaseReceipt tx={tx} onAgain={onAgain} />
  if (status === 'failed' || status === 'reversed') {
    const reversed = status === 'reversed' || tx.refunded
    return (
      <div data-testid={status === 'failed' ? 'result-failed' : 'result-reversed'}>
        <Banner tone={reversed ? 'violet' : 'red'} icon={reversed ? RotateCcw : TriangleAlert} title={reversed ? 'Purchase refunded' : 'Purchase failed'}>
          <p>{tx.failureReason || (reversed ? 'The network could not deliver this purchase.' : "The purchase didn't go through.")} {tx.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p>
          <p className="mt-1" data-testid="refund-note">
            {reversed
              ? 'The money was returned to your wallet.'
              : "If your wallet was charged, it is reversed automatically. We'll show the refund on this transaction as soon as it happens."}
          </p>
        </Banner>
        <div className="flex flex-wrap justify-center gap-3">
          <Button onClick={onAgain}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Try again</Button>
          <Link to="/dashboard/transactions" className="btn-outline">View transactions</Link>
          {tx.reference && <Link to={reportProblemPath(tx.reference)} className="btn-outline">Report a problem</Link>}
        </div>
      </div>
    )
  }
  const slow = polling?.isSlow
  return (
    <div data-testid="result-processing">
      <Banner tone="blue" icon={slow ? Clock : Loader2} spin={!slow} title={slow ? 'Still processing' : 'Processing your purchase'}>
        {slow
          ? <p>This is taking longer than usual. You don't need to wait here: we'll notify you as soon as it completes, and refund you automatically if it fails. {tx?.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p>
          : <p>Your purchase is on its way. This page updates by itself. {tx?.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p>}
      </Banner>
      <div className="flex flex-wrap justify-center gap-3">
        {slow && <Button variant="outline" onClick={onRestartPolling}>Check again</Button>}
        <Link to="/dashboard/transactions" className="btn-outline">View transactions</Link>
        {slow && tx?.reference && <Link to={reportProblemPath(tx.reference)} className="btn-outline">Report a problem</Link>}
      </div>
    </div>
  )
}

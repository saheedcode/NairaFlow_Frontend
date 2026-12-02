import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, BookmarkPlus, Check, CircleCheck, Clock, History, Loader2, Printer, RefreshCw, RotateCcw, Share2, ShieldCheck, Trash2, TriangleAlert, Zap } from 'lucide-react'
import { Card, CardTitle } from '../../components/dashboard/ui.jsx'
import { Button, ConfirmDialog, CopyButton, EmptyState, ErrorState, Modal, SkeletonRows, StatusPill, useToast } from '../../components/ui/index.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { formatNaira } from '../../lib/money.js'
import { reportProblemPath } from '../disputes/adapters.js'
import { Banner, ErrorWithAction } from '../send/SendBlocks.jsx'
import { balanceAfter, exceedsBalance } from '../send/adapters.js'
import { useSecondsLeft } from '../send/useSendData.js'
import { SUBSCRIPTION_LABELS, VARIANT_LABELS, iconForKind, kindMeta, maskMeter } from './adapters.js'

const money = (k) => (k === null || k === undefined ? '—' : formatNaira(k))

// ---------- categories ----------
export function CategoryTabs({ categories, value, onChange }) {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1" role="tablist" aria-label="Bill categories" aria-orientation="vertical">
      {categories.map((c) => {
        const on = c.id === value
        const Icon = iconForKind(c.kind)
        return (
          <li key={c.id}>
            <button
              type="button"
              role="tab"
              aria-selected={on}
              aria-disabled={!c.supported || undefined}
              disabled={!c.supported}
              onClick={() => onChange(c.id)}
              className={`flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-60 lg:p-3 ${on ? 'bg-brand-100/80 ring-1 ring-brand-200' : 'hover:bg-slate-50 disabled:hover:bg-transparent'}`}
            >
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full lg:h-11 lg:w-11 ${on ? 'bg-brand-200/70 text-brand-600' : 'bg-blue-100 text-blue-600'}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-bold ${on ? 'text-brand-700' : 'text-ink-700'}`}>{c.label}</span>
                <span className="hidden truncate text-xs text-ink-500 lg:block">{c.supported ? c.hint : 'Coming soon'}</span>
              </span>
              {!c.supported && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-ink-500 lg:hidden">Soon</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function CategoryTabsSkeleton() {
  return <SkeletonRows rows={4} className="mt-3" />
}

// ---------- notices ----------
/** The provider (or the whole service) is down. Retry re-runs the step the user was on. */
export function ProviderDownNotice({ name, onRetry, retrying }) {
  return (
    <div role="alert" data-testid="provider-down" className="flex flex-col gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-100 sm:flex-row sm:items-center">
      <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 font-semibold">{name ? `${name} is` : 'This provider is'} not responding right now. Nothing was charged. Please try again in a few minutes.</p>
      {onRetry && <Button variant="outline" onClick={onRetry} loading={retrying} className="!px-3 !py-1.5 text-xs">Retry</Button>}
    </div>
  )
}

// ---------- confirmation ----------
function Row({ label, children, strong, testId }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd data-testid={testId} className={`min-w-0 break-words text-right ${strong ? 'text-base font-extrabold text-royal-900' : 'font-bold'}`}>{children}</dd>
    </div>
  )
}

/**
 * Review before paying. Every fee/VAT line and the total are the backend QUOTE's. If this backend has no quote
 * endpoint (`quote === null`), only the amount is shown, with a note that fees appear on the receipt.
 */
export function BillConfirmModal({ open, summary, quote, balanceKobo, error, busy, requoting, onConfirm, onCancel, onRefresh }) {
  const left = useSecondsLeft(quote?.expiresAtMs ?? null)
  if (!summary) return null
  const totalKobo = quote ? quote.totalKobo : summary.amountKobo
  const expired = quote?.expiresAtMs != null && left === 0
  const short = exceedsBalance(balanceKobo, totalKobo)
  const after = balanceAfter(balanceKobo, totalKobo)
  return (
    <Modal
      open={open}
      onClose={onCancel}
      dismissible={!busy}
      role="alertdialog"
      title="Confirm bill payment"
      description={summary.kind === 'electricity' ? "Check the customer name and meter number. Utility tokens can't be taken back once issued." : 'Check the customer name and account details. Completed payments can only be reversed by the provider.'}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
          {expired ? (
            <Button onClick={onRefresh} loading={requoting} loadingText="Refreshing…"><RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh quote</Button>
          ) : (
            <Button onClick={onConfirm} loading={busy} loadingText="Paying…" disabled={short || requoting}>Confirm &amp; pay</Button>
          )}
        </>
      }
    >
      <dl className="divide-y divide-slate-100">
        <Row label="Service">{summary.categoryLabel}{summary.variant ? ` (${VARIANT_LABELS[summary.variant] || summary.variant})` : ''}</Row>
        <Row label="Provider">{summary.providerName}</Row>
        <Row label="Customer name" testId="c-customer">{summary.customerName}</Row>
        {summary.address && <Row label="Address" testId="c-address">{summary.address}</Row>}
        <Row label={summary.idLabel} testId="c-meter">{summary.customerId}</Row>
        {summary.planName && <Row label={summary.subscriptionType === 'renew' ? 'Renewing plan' : 'New plan'} testId="c-plan">{summary.planName}</Row>}
        <Row label={summary.planName ? 'Plan price' : 'Amount'} testId="c-amount">{money(quote ? quote.amountKobo : summary.amountKobo)}</Row>
        {quote?.lines.map((l) => <Row key={l.key} label={l.label}>{money(l.kobo)}</Row>)}
        <Row label={quote ? 'Total to pay' : 'Amount to pay'} strong testId="c-total">{money(totalKobo)}</Row>
        <Row label="Wallet balance" testId="c-balance">{money(balanceKobo)}</Row>
        <Row label="Balance after" testId="c-after">{after === null ? '—' : money(after)}</Row>
      </dl>
      {!quote && <p data-testid="no-quote-note" className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-ink-500">Any service fee or VAT is confirmed on your receipt.</p>}
      {quote && left !== null && !expired && <p className="mt-3 text-xs text-ink-500" role="timer" aria-live="off">Quote valid for {left}s</p>}
      {expired && <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">This quote has expired. Refresh it to see the current amounts.</p>}
      <p className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" /> If the provider can't deliver, you're refunded automatically.</p>
      {short && <ErrorWithAction className="mt-3" error={{ code: 'insufficient_funds', message: '' }} />}
      {error && <ErrorWithAction className="mt-3" error={error} />}
    </Modal>
  )
}

// ---------- token + receipt ----------
/** Large, copyable prepaid token. The copied value is the exact string the backend returned. */
export function TokenBlock({ token, units }) {
  const toast = useToast()
  return (
    <div className="mb-4 w-full rounded-2xl bg-brand-50 p-4 text-center ring-1 ring-brand-100" data-testid="token-block">
      <p className="text-xs font-bold uppercase tracking-wide text-brand-700">Your prepaid token</p>
      <p data-testid="token" className="mt-1 break-all font-mono text-3xl font-extrabold tracking-widest text-royal-900">{token}</p>
      {units && <p className="mt-1 text-sm font-semibold text-ink-700">{units} units</p>}
      <div className="no-print mt-1">
        <CopyButton value={token} label="Copy token" onResult={(ok) => (ok ? toast.success('Token copied') : toast.error("Couldn't copy the token."))} />
      </div>
    </div>
  )
}

function ReceiptRow({ label, children, testId }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd data-testid={testId} className="min-w-0 break-all text-right font-bold">{children}</dd>
    </div>
  )
}

export function BillReceipt({ tx, tokenWaiting, tokenGaveUp, onAgain }) {
  const toast = useToast()
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  async function share() {
    // Deliberately no token and no full meter number in shared text.
    const text = `NairaFlow ${tx.categoryLabel}${tx.providerName ? ` (${tx.providerName})` : ''}: ${money(tx.amountKobo)} for ${tx.idLabel.toLowerCase()} ${maskMeter(tx.customerId)} (ref ${tx.reference})`
    try {
      await navigator.share({ title: 'NairaFlow receipt', text })
    } catch (e) {
      if (e?.name !== 'AbortError') toast.error("Couldn't open the share sheet. Use Copy instead.")
    }
  }
  return (
    <div className="flex flex-col items-center py-4 text-center" data-testid="result-success">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-brand-100 text-brand-600"><CircleCheck className="h-9 w-9" aria-hidden="true" /></span>
      <h2 className="mt-4 text-2xl font-extrabold text-royal-900">Payment successful</h2>
      <p className="mt-1 text-sm text-ink-500">Confirmed by NairaFlow. Keep this receipt for your records.</p>

      {tx.token && <div className="mt-5 w-full max-w-md"><TokenBlock token={tx.token} units={tx.units} /></div>}
      {tokenWaiting && (
        <p role="status" data-testid="token-waiting" className="mt-5 flex max-w-md items-center gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800 ring-1 ring-blue-100">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Your payment went through. We're fetching your token and it will appear here.
        </p>
      )}
      {tokenGaveUp && (
        <p role="status" data-testid="token-late" className="mt-5 max-w-md rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-100">
          Your token is taking longer than usual. It will show on this receipt under{' '}
          <Link to={`/dashboard/transactions/${encodeURIComponent(tx.reference)}`} className="underline">Transactions</Link>
          {' '}as soon as the provider issues it. You are not charged twice.
        </p>
      )}

      <section id="receipt" aria-label="Bill payment receipt" className="mt-6 w-full max-w-md rounded-2xl bg-slate-50 p-4 text-left ring-1 ring-slate-100">
        <p className="mb-2 hidden text-lg font-extrabold print:block">NairaFlow bill payment receipt</p>
        <dl className="divide-y divide-slate-200/70">
          <ReceiptRow label="Reference" testId="receipt-reference">{tx.reference || '—'}</ReceiptRow>
          <ReceiptRow label="Service">{tx.categoryLabel}{tx.variant ? ` (${VARIANT_LABELS[tx.variant] || tx.variant})` : ''}</ReceiptRow>
          {tx.providerName && <ReceiptRow label="Provider">{tx.providerName}</ReceiptRow>}
          {tx.customerName && <ReceiptRow label="Customer">{tx.customerName}</ReceiptRow>}
          {tx.address && <ReceiptRow label="Address">{tx.address}</ReceiptRow>}
          <ReceiptRow label={tx.idLabel}>{tx.customerId || '—'}</ReceiptRow>
          {tx.planName && <ReceiptRow label="Plan" testId="receipt-plan">{tx.planName}{tx.subscriptionType ? ` (${tx.subscriptionType === 'renew' ? 'renewal' : 'plan change'})` : ''}</ReceiptRow>}
          {tx.token && <ReceiptRow label="Token" testId="receipt-token">{tx.token}</ReceiptRow>}
          {tx.units && <ReceiptRow label="Units">{tx.units}</ReceiptRow>}
          <ReceiptRow label="Amount">{money(tx.amountKobo)}</ReceiptRow>
          {tx.feeLines.map((l) => <ReceiptRow key={l.key} label={l.label}>{money(l.kobo)}</ReceiptRow>)}
          {tx.taxLines.map((l) => <ReceiptRow key={l.key} label={l.label}>{money(l.kobo)}</ReceiptRow>)}
          {tx.totalKobo !== null && <ReceiptRow label="Total debited" testId="receipt-total">{money(tx.totalKobo)}</ReceiptRow>}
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
        <Button onClick={onAgain}><Zap className="h-4 w-4" aria-hidden="true" /> Pay another bill</Button>
        <Link to="/dashboard/transactions" className="btn-outline">View transactions</Link>
      </div>
    </div>
  )
}

/**
 * What the user sees after Confirm. Status is ONLY what the backend reported: `confirming` (outcome unknown) is not
 * "failed", and neither is a slow poll. Retrying uses the same Idempotency-Key, so nothing is ever paid twice.
 */
export function BillResultView({ phase, tx, polling, tokenWaiting, tokenGaveUp, onCheckAgain, onAgain, onRestartPolling }) {
  if (phase === 'confirming') {
    return (
      <div data-testid="result-confirming">
        <Banner tone="amber" icon={Loader2} spin title="Confirming your payment">
          <p>We couldn't get an answer from the server yet, so we're checking. <strong>Please don't pay again</strong>; you will not be charged twice.</p>
        </Banner>
        <div className="flex justify-center"><Button variant="outline" onClick={onCheckAgain}>Check again</Button></div>
      </div>
    )
  }
  const status = tx?.status
  if (status === 'successful') return <BillReceipt tx={tx} tokenWaiting={tokenWaiting} tokenGaveUp={tokenGaveUp} onAgain={onAgain} />
  if (status === 'failed' || status === 'reversed') {
    const reversed = status === 'reversed' || tx.refunded
    return (
      <div data-testid={status === 'failed' ? 'result-failed' : 'result-reversed'}>
        <Banner tone={reversed ? 'violet' : 'red'} icon={reversed ? RotateCcw : TriangleAlert} title={reversed ? 'Payment refunded' : 'Payment failed'}>
          <p>{tx.failureReason || (reversed ? 'The provider could not complete this payment.' : "The payment didn't go through.")} {tx.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p>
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
      <Banner tone="blue" icon={slow ? Clock : Loader2} spin={!slow} title={slow ? 'Still processing' : 'Processing your payment'}>
        {slow
          ? <p>This is taking longer than usual. You don't need to wait here: we'll notify you as soon as it completes, and refund you automatically if it fails. {tx?.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p>
          : <p>Your payment is with the provider. This page updates by itself{tx?.variant === 'prepaid' ? ' and will show your token here when it is ready' : ' as soon as it is confirmed'}. {tx?.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p>}
      </Banner>
      <div className="flex flex-wrap justify-center gap-3">
        {slow && <Button variant="outline" onClick={onRestartPolling}>Check again</Button>}
        <Link to="/dashboard/transactions" className="btn-outline">View transactions</Link>
        {tx?.reference && <Link to={reportProblemPath(tx.reference)} className="btn-outline">Report a problem</Link>}
      </div>
    </div>
  )
}

// ---------- validated customer ----------
export function ValidatedCustomer({ validation, onChange, disabled, changeLabel = 'Change meter', onSave, saving, saved }) {
  return (
    <div data-testid="validated-customer" role="status" className="flex items-start gap-3 rounded-xl bg-brand-50 px-4 py-3 ring-1 ring-brand-100">
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-600 text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-brand-700">Customer verified</p>
        <p className="mt-0.5 break-words font-extrabold text-royal-900" data-testid="customer-name">{validation.name}</p>
        {validation.address && <p className="break-words text-ink-700" data-testid="customer-address">{validation.address}</p>}
        {validation.currentPlan?.name && (
          <p className="mt-1 break-words text-ink-700" data-testid="customer-plan">Current plan: <strong>{validation.currentPlan.name}</strong>{validation.dueDate ? <span className="text-ink-500"> (due {validation.dueDate})</span> : null}</p>
        )}
        {validation.outstandingKobo != null && validation.outstandingKobo > 0 && <p className="mt-1 text-xs font-semibold text-amber-800">Outstanding balance: {money(validation.outstandingKobo)}</p>}
        {onSave && (
          <button type="button" onClick={onSave} disabled={disabled || saving || saved} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-royal underline disabled:no-underline disabled:opacity-60">
            {saved ? <Bookmark className="h-3.5 w-3.5" aria-hidden="true" /> : <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />}
            {saved ? 'Saved for next time' : saving ? 'Saving…' : 'Save for next time'}
          </button>
        )}
      </div>
      <button type="button" onClick={onChange} disabled={disabled} className="shrink-0 text-xs font-bold text-royal underline disabled:opacity-50">{changeLabel}</button>
    </div>
  )
}

// ---------- cable TV: plans ----------
/** Renew the current plan, or upgrade / change to another. `canRenew` is false when we can't tell which listed plan is current. */
export function SubscriptionToggle({ mode, canRenew, onChange, disabled }) {
  if (!canRenew) return null
  return (
    <div>
      <p id="sub-type-label" className="mb-2 text-sm font-bold text-ink-700">What would you like to do?</p>
      <div role="group" aria-labelledby="sub-type-label" className="grid grid-cols-2 gap-2.5">
        {['renew', 'change'].map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            disabled={disabled}
            onClick={() => onChange(m)}
            className={`flex items-center justify-center rounded-xl px-3 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${mode === m ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-glow' : 'bg-slate-50 text-ink-700 ring-1 ring-slate-200 hover:bg-slate-100'}`}
          >
            {SUBSCRIPTION_LABELS[m]}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The current plan being renewed: name and the BACKEND's price. Nothing to choose. */
export function RenewSummary({ bouquet }) {
  return (
    <div data-testid="renew-summary" className="flex items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3 text-sm ring-1 ring-slate-100">
      <span className="min-w-0"><span className="block text-xs font-bold uppercase tracking-wide text-ink-500">Renewing</span><span className="block break-words font-extrabold text-royal-900">{bouquet.name}</span>{bouquet.validity && <span className="block text-xs text-ink-500">{bouquet.validity}</span>}</span>
      <span className="shrink-0 text-base font-extrabold text-brand-700" data-testid="renew-price">{money(bouquet.priceKobo)}</span>
    </div>
  )
}

/** Radio list of bouquets with prices. The price shown (and later paid) is the backend's. */
export function BouquetPicker({ bouquets, value, currentCode, onChange, disabled, error }) {
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="mb-2 text-sm font-bold text-ink-700">Choose a plan</legend>
      <ul className="max-h-80 space-y-2 overflow-y-auto pr-1" data-testid="bouquet-list">
        {bouquets.map((b) => {
          const on = b.code === value
          return (
            <li key={b.code}>
              <label className={`flex cursor-pointer items-center gap-3 rounded-xl px-4 py-3 ring-1 transition focus-within:ring-2 focus-within:ring-brand-500 ${on ? 'bg-brand-50 ring-brand-300' : 'bg-white ring-slate-200 hover:bg-slate-50'}`}>
                <input type="radio" name="bouquet" value={b.code} checked={on} onChange={() => onChange(b.code)} className="h-4 w-4 shrink-0 accent-brand-600" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-bold">{b.name}{b.code === currentCode && <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 align-middle text-[10px] font-extrabold uppercase tracking-wide text-ink-500">Current</span>}</span>
                  {(b.validity || b.description) && <span className="block break-words text-xs text-ink-500">{[b.validity, b.description].filter(Boolean).join(' • ')}</span>}
                </span>
                <span className="shrink-0 text-sm font-extrabold text-brand-700">{money(b.priceKobo)}</span>
              </label>
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{error}</p>}
    </fieldset>
  )
}

// ---------- saved beneficiaries ----------
/** Saved meter / smartcard numbers. Choosing one fills the form and STILL validates it; remove asks first. */
export function SavedBeneficiaries({ data, providers, kind, onPick, disabled }) {
  const toast = useToast()
  const { items, isLoading, isError, error, refetch, isFetching, supported, remove } = data
  const [target, setTarget] = useState(null)
  const meta = kindMeta(kind)
  if (!supported) return null
  if (isLoading) return <SkeletonRows rows={2} className="mt-1" />
  if (isError) return <ErrorState error={error} title="Couldn't load saved numbers" onRetry={() => refetch()} retrying={isFetching} className="!py-4" />
  if (items.length === 0) return null

  async function confirmRemove() {
    try {
      await remove.mutateAsync(target.id)
      toast.success('Removed')
      setTarget(null)
    } catch {
      toast.error("Couldn't remove it. Please try again.")
    }
  }

  return (
    <section aria-labelledby="saved-title" data-testid="saved-beneficiaries">
      <h3 id="saved-title" className="mb-2 text-sm font-bold text-ink-700">Saved {meta.noun}s</h3>
      <ul className="space-y-2">
        {items.map((b) => {
          const provider = providers.find((p) => p.code === b.providerCode)
          const unavailable = !provider || provider.down
          return (
            <li key={b.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-100">
              <button type="button" onClick={() => onPick(b)} disabled={disabled || unavailable} className="min-w-0 flex-1 text-left disabled:cursor-not-allowed disabled:opacity-60" aria-label={`Use saved ${meta.noun} ${b.label}`}>
                <span className="block truncate text-sm font-bold">{b.label}</span>
                <span className="block truncate text-xs text-ink-500">{[provider?.name || b.providerName, maskMeter(b.customerId)].filter(Boolean).join(' • ')}{unavailable ? ' • provider unavailable' : ''}</span>
              </button>
              <button type="button" onClick={() => setTarget(b)} disabled={disabled} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50" aria-label={`Remove saved ${meta.noun} ${b.label}`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        open={Boolean(target)}
        title="Remove saved number?"
        description={target ? `${target.label} (${maskMeter(target.customerId)}) will be removed from your saved list. Your payment history is not affected.` : ''}
        confirmLabel="Remove"
        destructive
        loading={remove.isPending}
        onConfirm={confirmRemove}
        onCancel={() => setTarget(null)}
      />
    </section>
  )
}

// ---------- recents ----------
export function RecentBillsCard({ data }) {
  const { recents, isLoading, isError, error, refetch, isFetching } = data
  return (
    <Card className="!p-5">
      <CardTitle icon={History} action={<Link to="/dashboard/transactions" className="text-sm font-bold text-royal hover:underline">View all</Link>}>Recent Bill Payments</CardTitle>
      {isLoading ? (
        <SkeletonRows rows={3} className="mt-3" />
      ) : isError ? (
        <ErrorState error={error} title="Couldn't load recent payments" onRetry={() => refetch()} retrying={isFetching} className="!py-6" />
      ) : recents.length === 0 ? (
        <EmptyState icon={Zap} title="No bill payments yet" description="Your bill payments will show up here." className="!py-6" />
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {recents.map((r) => {
            const Icon = iconForKind(r.kind)
            return (
              <li key={r.key} className="flex items-center gap-3.5 py-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-500"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{r.title}</span>
                  <span className="block truncate text-xs text-ink-500">{formatLagosDateTime(r.createdAt)}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="text-sm font-extrabold text-brand-600">{money(r.amountKobo)}</span>
                  {r.status && <StatusPill status={r.status} />}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

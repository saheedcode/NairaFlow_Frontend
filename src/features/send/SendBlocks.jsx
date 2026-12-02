import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CircleAlert, CircleCheck, Clock, History, KeyRound, Loader2, Printer, RotateCcw, Send, Share2, ShieldCheck, TriangleAlert, UserCheck } from 'lucide-react'
import { Card, CardTitle, Initials } from '../../components/dashboard/ui.jsx'
import { Button, CopyButton, EmptyState, Input, Modal, SkeletonRows, StatusPill, useToast } from '../../components/ui/index.js'
import { useIdempotentSubmit } from '../../hooks/useIdempotentSubmit.js'
import { authorizeTransfer } from '../../lib/api/transfers.js'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { formatNaira } from '../../lib/money.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { balanceAfter, errorAction, exceedsBalance } from './adapters.js'
import { useSecondsLeft } from './useSendData.js'

/** Error text plus the shortcut that fixes it (Fund wallet / Upgrade tier). */
export function ErrorWithAction({ error, className = '' }) {
  if (!error) return null
  const action = errorAction(error)
  return (
    <div role="alert" className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ${className}`}>
      <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{getErrorMessage(error)}</span>
      {action && <Link to={action.to} className="font-bold underline">{action.label}</Link>}
    </div>
  )
}

// ---------- recipient ----------
export function RecipientStatus({ resolve }) {
  const { state, recipient, error } = resolve
  return (
    <div aria-live="polite" className="mt-2 min-h-[1.5rem]">
      {state === 'typing' || state === 'resolving' ? (
        <p className="flex items-center gap-2 text-sm text-ink-500"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Looking up recipient…</p>
      ) : state === 'found' && recipient ? (
        <div data-testid="resolved-recipient" className="flex items-center gap-3 rounded-2xl bg-brand-50 p-3 ring-1 ring-brand-100">
          <Initials text={recipient.initials} i={2} className="h-11 w-11 text-sm" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate font-extrabold">{recipient.name}</span>
            <span className="block text-xs text-ink-500">Check this is the right person before you send</span>
          </span>
          <UserCheck className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
        </div>
      ) : state === 'error' ? (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-red-600"><CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />{error ? getErrorMessage(error) : "We couldn't verify this recipient. Check the details and try again."}</p>
      ) : null}
    </div>
  )
}

export function RecentRecipients({ recent, onPick, disabled }) {
  const { recipients, isLoading, isError, error, refetch, isFetching } = recent
  return (
    <Card className="!p-5" aria-labelledby="recent-title">
      <CardTitle icon={History}><span id="recent-title">Recent recipients</span></CardTitle>
      {isLoading ? (
        <SkeletonRows rows={3} className="mt-4" />
      ) : isError ? (
        <div role="alert" className="mt-4 text-sm"><p className="text-ink-500">{getErrorMessage(error)}</p><Button variant="outline" className="mt-3" onClick={refetch} loading={isFetching}>Retry</Button></div>
      ) : recipients.length === 0 ? (
        <EmptyState title="No recipients yet" description="People you send money to will appear here for quick access." className="!py-6" />
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {recipients.map((r, i) => (
            <li key={r.identifier}>
              <button type="button" disabled={disabled} onClick={() => onPick(r)} className="flex w-full items-center gap-3.5 rounded-xl py-3 text-left transition hover:bg-slate-50/80 disabled:opacity-60 sm:px-1">
                <Initials text={r.initials} i={i} className="h-11 w-11 text-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{r.name}</span>
                  <span className="block truncate text-xs text-ink-500">{r.lastAmountKobo !== null ? `Last sent ${formatNaira(r.lastAmountKobo)}` : 'Send again'}</span>
                </span>
                <ArrowRight className="h-4 w-4 text-ink-400" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ---------- quote confirmation ----------
function Row({ label, children, strong = false, testId }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-2.5 ${strong ? 'text-base' : 'text-sm'}`}>
      <dt className={strong ? 'font-extrabold' : 'text-ink-500'}>{label}</dt>
      <dd data-testid={testId} className={`min-w-0 text-right ${strong ? 'text-lg font-extrabold' : 'font-bold'}`}>{children}</dd>
    </div>
  )
}

/**
 * Confirmation of a backend quote. Every number is the backend's (`fee_kobo`, `total_kobo`...). Confirm is disabled when
 * the total exceeds the balance or the quote has expired; an expired quote must be refreshed, never sent.
 */
export function QuoteConfirmModal({ open, quote, recipient, balanceKobo, note, notice, error, busy, requoting, onConfirm, onCancel, onRefresh }) {
  const left = useSecondsLeft(quote?.expiresAtMs ?? null)
  if (!quote) return null
  const expired = left === 0
  const short = exceedsBalance(balanceKobo, quote.totalKobo)
  const after = quote.balanceAfterKobo ?? balanceAfter(balanceKobo, quote.totalKobo)
  const mm = left === null ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  return (
    <Modal
      open={open}
      onClose={onCancel}
      dismissible={!busy}
      role="alertdialog"
      title="Confirm transfer"
      description="Review the details. The fee is added on top, so the recipient gets the full amount."
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
          {expired ? (
            <Button onClick={onRefresh} loading={requoting}>Refresh quote</Button>
          ) : (
            <Button onClick={onConfirm} loading={busy} loadingText="Sending…" disabled={short || requoting}>Confirm &amp; send</Button>
          )}
        </>
      }
    >
      {notice && <p role="status" className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 ring-1 ring-amber-100">{notice}</p>}
      <dl className="divide-y divide-slate-100">
        <Row label="Recipient"><span className="truncate">{recipient?.name}</span></Row>
        <Row label="Transfer amount" testId="q-amount">{formatNaira(quote.amountKobo)}</Row>
        <Row label={quote.ratePercent ? `Fee (${quote.ratePercent}%)` : 'Fee'} testId="q-fee">{formatNaira(quote.feeKobo)}</Row>
        <Row label="Total debit" strong testId="q-total">{formatNaira(quote.totalKobo)}</Row>
        <Row label="Balance after" testId="q-after">{after === null ? '—' : formatNaira(after)}</Row>
        {note && <Row label="Note"><span className="truncate">{note}</span></Row>}
      </dl>
      <p className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" /> Recipient receives the full amount.</p>
      {left !== null && (
        <p className={`mt-3 flex items-center gap-1.5 text-sm font-semibold ${expired ? 'text-red-600' : 'text-ink-500'}`} role={expired ? 'alert' : undefined}>
          <Clock className="h-4 w-4" aria-hidden="true" />
          {expired ? 'This quote has expired. Refresh it to see the latest amounts.' : <>Quote valid for <span data-testid="q-countdown" className="tabular-nums">{mm}</span></>}
        </p>
      )}
      {short && <ErrorWithAction className="mt-3" error={{ code: 'insufficient_funds', message: '' }} />}
      {error && <ErrorWithAction className="mt-3" error={error} />}
    </Modal>
  )
}

// ---------- step-up (PIN / OTP) ----------
export function StepUpModal({ open, reference, onClose, onAuthorized }) {
  const [code, setCode] = useState('')
  const [clientError, setClientError] = useState('')
  const ref = useRef(null)
  const { submit, status, error, reset, isBusy } = useIdempotentSubmit((values, opts) => authorizeTransfer(reference, values, opts))
  useEffect(() => {
    if (!open) {
      setCode('')
      setClientError('')
      reset()
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  async function onSubmit(e) {
    e.preventDefault()
    if (!/^\d{4,8}$/.test(code)) return setClientError('Enter your 4 to 8 digit PIN or code.')
    setClientError('')
    const out = await submit({ code })
    if (out.ok) onAuthorized()
  }
  const fieldError = clientError || error?.fields?.code || ''
  return (
    <Modal open={open} onClose={onClose} dismissible={!isBusy} initialFocusRef={ref} title="Authorize this transfer" description="Enter your transaction PIN or the code we sent you to approve it.">
      <form onSubmit={onSubmit} noValidate>
        <Input ref={ref} label="PIN or code" inputMode="numeric" autoComplete="one-time-code" type="password" maxLength={8} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setClientError('') }} error={fieldError} disabled={isBusy} prefix={<KeyRound className="h-4 w-4" aria-hidden="true" />} required />
        {status === 'confirming' && <p role="status" className="mt-3 text-sm font-semibold text-amber-900">Confirming… please don't submit again.</p>}
        {status === 'error' && !error?.fields?.code && <ErrorWithAction className="mt-3" error={error} />}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={isBusy}>Not now</Button>
          <Button type="submit" loading={isBusy} loadingText="Authorizing…">Authorize</Button>
        </div>
      </form>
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

export function Receipt({ tx, onSendAgain }) {
  const toast = useToast()
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  async function share() {
    const text = `NairaFlow transfer ${tx.reference}: ${tx.amountKobo === null ? '' : formatNaira(tx.amountKobo)} to ${tx.recipientName || 'recipient'}`
    try {
      await navigator.share({ title: 'NairaFlow receipt', text })
    } catch (e) {
      if (e?.name !== 'AbortError') toast.error("Couldn't open the share sheet. Use Copy instead.")
    }
  }
  return (
    <div className="flex flex-col items-center py-4 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-brand-100 text-brand-600"><CircleCheck className="h-9 w-9" aria-hidden="true" /></span>
      <h2 className="mt-4 text-2xl font-extrabold text-royal-900">Transfer successful</h2>
      <p className="mt-1 text-sm text-ink-500">Confirmed by NairaFlow. Keep this receipt for your records.</p>
      <section id="receipt" aria-label="Transfer receipt" className="mt-6 w-full max-w-md rounded-2xl bg-slate-50 p-4 text-left ring-1 ring-slate-100">
        <dl className="divide-y divide-slate-200/70">
          <ReceiptRow label="Reference"><span data-testid="receipt-reference">{tx.reference || '—'}</span></ReceiptRow>
          <ReceiptRow label="Recipient">{tx.recipientName || '—'}</ReceiptRow>
          <ReceiptRow label="Amount">{tx.amountKobo === null ? '—' : formatNaira(tx.amountKobo)}</ReceiptRow>
          <ReceiptRow label="Fee">{tx.feeKobo === null ? '—' : formatNaira(tx.feeKobo)}</ReceiptRow>
          <ReceiptRow label="Total debited">{tx.totalKobo === null ? '—' : formatNaira(tx.totalKobo)}</ReceiptRow>
          {tx.note && <ReceiptRow label="Note">{tx.note}</ReceiptRow>}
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
        <Button onClick={onSendAgain}><Send className="h-4 w-4" aria-hidden="true" /> Send again</Button>
        <Link to="/dashboard/transactions" className="btn-outline">View transactions</Link>
      </div>
    </div>
  )
}

export function Banner({ tone, icon: Icon, title, children, spin }) {
  const tones = { amber: 'bg-amber-100 text-amber-700', blue: 'bg-blue-100 text-blue-700', red: 'bg-red-100 text-red-600', violet: 'bg-violet-100 text-violet-700' }
  return (
    <div className="flex flex-col items-center py-8 text-center" role="status" aria-live="polite">
      <span className={`grid h-16 w-16 place-items-center rounded-full ${tones[tone]}`}><Icon className={`h-9 w-9 ${spin ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" /></span>
      <h2 className="mt-4 text-2xl font-extrabold text-royal-900">{title}</h2>
      <div className="mt-2 max-w-sm text-sm text-ink-500">{children}</div>
    </div>
  )
}

/**
 * What the user sees after pressing Confirm. The status shown is ONLY what the backend reported:
 * `confirming` (no answer yet, outcome unknown) is not "failed", and neither is a slow poll.
 */
export function ResultView({ phase, tx, polling, onCheckAgain, onAuthorize, onSendAgain, onRestartPolling }) {
  if (phase === 'confirming') {
    return (
      <div data-testid="result-confirming">
        <Banner tone="amber" icon={Loader2} spin title="Confirming your transaction">
          <p>We couldn't get an answer from the server yet, so we're checking. <strong>Please don't send it again</strong>; your money is safe and this will not be charged twice.</p>
        </Banner>
        <div className="flex justify-center"><Button variant="outline" onClick={onCheckAgain}>Check again</Button></div>
      </div>
    )
  }
  const status = tx?.status
  if (status === 'successful') return <Receipt tx={tx} onSendAgain={onSendAgain} />
  if (status === 'failed') {
    return (
      <div data-testid="result-failed">
        <Banner tone="red" icon={TriangleAlert} title="Transfer failed">
          <p>{tx.failureReason || "The transfer didn't go through."} {tx.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p>
          <p className="mt-1">You were not charged, or any amount taken was returned to your wallet.</p>
        </Banner>
        <div className="flex flex-wrap justify-center gap-3"><Button onClick={onSendAgain}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Send again</Button><Link to="/dashboard/help" className="btn-outline">Contact support</Link></div>
      </div>
    )
  }
  if (status === 'reversed') {
    return (
      <div data-testid="result-reversed">
        <Banner tone="violet" icon={RotateCcw} title="Transfer reversed">
          <p>This transfer was reversed and the money was returned to your wallet. {tx.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p>
        </Banner>
        <div className="flex flex-wrap justify-center gap-3"><Button onClick={onSendAgain}>Send again</Button><Link to="/dashboard/transactions" className="btn-outline">View transactions</Link></div>
      </div>
    )
  }
  if (status === 'pending_authorization') {
    return (
      <div data-testid="result-authorize">
        <Banner tone="amber" icon={KeyRound} title="Authorization needed"><p>Enter your PIN or code to approve this transfer. Nothing is sent until you do.</p></Banner>
        <div className="flex justify-center"><Button onClick={onAuthorize}>Authorize transfer</Button></div>
      </div>
    )
  }
  return (
    <div data-testid="result-processing">
      <Banner tone="blue" icon={polling?.isSlow ? Clock : Loader2} spin={!polling?.isSlow} title={polling?.isSlow ? 'Still processing' : 'Processing your transfer'}>
        {polling?.isSlow ? <p>This is taking longer than usual. You don't need to wait here: we'll notify you as soon as it completes. {tx?.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p> : <p>Your transfer is on its way. This page updates by itself. {tx?.reference && <span className="block text-xs">Ref: {tx.reference}</span>}</p>}
      </Banner>
      <div className="flex flex-wrap justify-center gap-3">
        {polling?.isSlow && <Button variant="outline" onClick={onRestartPolling}>Check again</Button>}
        <Link to="/dashboard/transactions" className="btn-outline">View transactions</Link>
      </div>
    </div>
  )
}

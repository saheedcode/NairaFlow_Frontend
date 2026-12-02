import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, CircleAlert, CircleCheck, Clock, Landmark, Loader2, Printer, RotateCcw, Search, Send, Share2, ShieldCheck, Trash2, TriangleAlert, UserCheck, UsersRound } from 'lucide-react'
import { Card, CardTitle, Initials } from '../../components/dashboard/ui.jsx'
import { Button, ConfirmDialog, CopyButton, EmptyState, Input, Modal, SkeletonRows, useToast } from '../../components/ui/index.js'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { formatNaira } from '../../lib/money.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { balanceAfter, exceedsBalance } from '../send/adapters.js'
import { useSecondsLeft } from '../send/useSendData.js'
import { Banner, ErrorWithAction } from '../send/SendBlocks.jsx'
import { filterBanks, lifecycleView, maskAccount } from './adapters.js'
import { reportProblemPath } from '../disputes/adapters.js'

// ---------- bank picker ----------
const MAX_SHOWN = 150

/** A button showing the chosen bank; opens a searchable list in a dialog (focus-trapped, keyboard friendly). */
export function BankPicker({ banks, isLoading, isError, error, onRetry, retrying, recentCodes, value, onChange, disabled }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const searchRef = useRef(null)
  const selected = banks.find((b) => b.code === value) || null
  const recent = useMemo(() => recentCodes.map((c) => banks.find((b) => b.code === c)).filter(Boolean), [recentCodes, banks])
  const results = useMemo(() => filterBanks(banks, query), [banks, query])
  const shown = results.slice(0, MAX_SHOWN)

  function close() {
    setOpen(false)
    setQuery('')
  }
  function choose(bank) {
    onChange(bank)
    close()
  }
  return (
    <div>
      <span className="mb-2 block text-sm font-bold text-ink-700" id="bank-picker-label">Bank</span>
      {isError ? (
        <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {getErrorMessage(error)} <Button variant="outline" className="ml-2 !px-3 !py-1 text-xs" onClick={onRetry} loading={retrying}>Retry</Button>
        </div>
      ) : (
        <button
          type="button"
          aria-labelledby="bank-picker-label bank-picker-value"
          aria-haspopup="dialog"
          disabled={disabled || isLoading}
          onClick={() => setOpen(true)}
          className="field w-full justify-between text-left disabled:opacity-60"
        >
          <Landmark className="h-5 w-5 shrink-0 text-royal" aria-hidden="true" />
          <span id="bank-picker-value" className={`min-w-0 flex-1 truncate ${selected ? 'font-bold' : 'text-ink-400'}`}>{isLoading ? 'Loading banks…' : selected ? selected.name : 'Select a bank'}</span>
          <ArrowRight className="h-4 w-4 shrink-0 rotate-90 text-ink-400" aria-hidden="true" />
        </button>
      )}
      <Modal open={open} onClose={close} title="Choose a bank" initialFocusRef={searchRef}>
        <Input ref={searchRef} label="Search banks" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. GTBank, Access, Opay" autoComplete="off" prefix={<Search className="h-4 w-4" aria-hidden="true" />} />
        {!query && recent.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-ink-500">Recently used</p>
            <ul className="mt-1 divide-y divide-slate-100">
              {recent.map((b) => <BankRow key={`r-${b.code}`} bank={b} active={b.code === value} onChoose={choose} />)}
            </ul>
          </div>
        )}
        <div className="mt-4">
          {!query && recent.length > 0 && <p className="text-xs font-bold uppercase tracking-wide text-ink-500">All banks</p>}
          {shown.length === 0 ? (
            <p role="status" className="py-6 text-center text-sm text-ink-500">No bank matches “{query}”.</p>
          ) : (
            <ul className="mt-1 max-h-[45vh] divide-y divide-slate-100 overflow-y-auto" aria-label="Banks">
              {shown.map((b) => <BankRow key={b.code} bank={b} active={b.code === value} onChoose={choose} />)}
            </ul>
          )}
          {results.length > MAX_SHOWN && <p className="mt-2 text-xs text-ink-500">Showing the first {MAX_SHOWN}. Keep typing to narrow the list.</p>}
        </div>
      </Modal>
    </div>
  )
}

function BankRow({ bank, active, onChoose }) {
  return (
    <li>
      <button type="button" onClick={() => onChoose(bank)} className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-3 text-left text-sm font-semibold hover:bg-slate-50">
        <span className="min-w-0 truncate">{bank.name}</span>
        {active && <Check className="h-4 w-4 shrink-0 text-brand-600" aria-label="Selected" />}
      </button>
    </li>
  )
}

// ---------- account name (must be confirmed) ----------
export function AccountStatus({ resolve, confirmed, onConfirmedChange }) {
  const { state, account, error, retry } = resolve
  const checkId = useId()
  return (
    <div aria-live="polite" className="mt-2 min-h-[1.5rem]">
      {state === 'resolving' ? (
        <p className="flex items-center gap-2 text-sm text-ink-500"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Checking the account name…</p>
      ) : state === 'found' && account ? (
        <div data-testid="resolved-account" className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-100">
          <div className="flex items-center gap-3">
            <Initials text={account.initials} i={2} className="h-12 w-12 text-sm" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-xs font-bold uppercase tracking-wide text-ink-500">Account name</span>
              <span data-testid="account-name" className="block break-words text-lg font-extrabold text-royal-900">{account.accountName}</span>
            </span>
            <UserCheck className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
          </div>
          <label htmlFor={checkId} className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm font-semibold">
            <input id={checkId} type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" checked={confirmed} onChange={(e) => onConfirmedChange(e.target.checked)} />
            <span>Yes, this is the account I want to pay. Transfers can’t be undone once the bank accepts them.</span>
          </label>
        </div>
      ) : state === 'error' ? (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error ? getErrorMessage(error) : "We couldn't verify this account. Check the bank and number, then try again."}</span>
          <Button variant="outline" className="!px-3 !py-1 text-xs" onClick={() => retry()}>Retry</Button>
        </div>
      ) : null}
    </div>
  )
}

// ---------- route health ----------
export function RouteNotice({ health }) {
  if (health.level === 'ok') return null
  if (health.level === 'unavailable') {
    return (
      <div role="alert" data-testid="route-unavailable" className="flex items-start gap-2.5 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{health.message || 'Transfers to this bank are unavailable right now. Please try again later or pick another bank.'}</span>
      </div>
    )
  }
  return (
    <div role="status" data-testid="route-degraded" className="flex items-start gap-2.5 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-100">
      <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>This route may be slow right now. {health.message ? `${health.message} ` : ''}If the transfer fails, you are refunded automatically.</span>
    </div>
  )
}

// ---------- quote confirmation ----------
function Row({ label, children, strong = false, testId }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-2.5 ${strong ? 'text-base' : 'text-sm'}`}>
      <dt className={strong ? 'font-extrabold' : 'text-ink-500'}>{label}</dt>
      <dd data-testid={testId} className={`min-w-0 break-words text-right ${strong ? 'text-lg font-extrabold' : 'font-bold'}`}>{children}</dd>
    </div>
  )
}

/** Bank-transfer confirmation. Every number (fee lines, total, balance after) is the backend's. */
export function BankQuoteModal({ open, quote, bank, account, accountNumber, balanceKobo, narration, notice, error, busy, requoting, onConfirm, onCancel, onRefresh }) {
  const left = useSecondsLeft(quote?.expiresAtMs ?? null)
  if (!quote) return null
  const expired = left === 0
  const short = exceedsBalance(balanceKobo, quote.totalKobo)
  const after = quote.balanceAfterKobo ?? balanceAfter(balanceKobo, quote.totalKobo)
  const mm = left === null ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  const lines = quote.lines.length ? quote.lines : [{ label: 'Fee', kobo: quote.feeKobo }]
  return (
    <Modal
      open={open}
      onClose={onCancel}
      dismissible={!busy}
      role="alertdialog"
      title="Confirm bank transfer"
      description="Review the details. Fees are added on top, so the account receives the full amount."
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
        <Row label="Account name" testId="q-account-name">{account?.accountName}</Row>
        <Row label="Bank">{bank?.name}</Row>
        <Row label="Account number" testId="q-account-number">{maskAccount(accountNumber)}</Row>
        <Row label="Transfer amount" testId="q-amount">{formatNaira(quote.amountKobo)}</Row>
        {lines.map((l, i) => <Row key={`${l.label}-${i}`} label={l.label} testId={`q-line-${i}`}>{formatNaira(l.kobo)}</Row>)}
        <Row label="Total debit" strong testId="q-total">{formatNaira(quote.totalKobo)}</Row>
        <Row label="Balance after" testId="q-after">{after === null ? '—' : formatNaira(after)}</Row>
        {narration && <Row label="Narration"><span className="break-words">{narration}</span></Row>}
      </dl>
      <p className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" /> If the transfer fails, the full debit is refunded to your wallet automatically.</p>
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

// ---------- lifecycle ----------
/** Initiated -> Pending authorization -> Processing -> Successful | Failed (refunded). Displays only the backend status. */
export function LifecycleSteps({ status, refunded }) {
  const { steps, terminal } = lifecycleView(status)
  const finalLabel = terminal === 'success' ? 'Successful' : terminal === 'failed' ? (refunded ? 'Failed (refunded)' : 'Failed') : 'Completed'
  const finalState = terminal ? 'done' : 'todo'
  const all = [...steps, { key: 'final', label: finalLabel, state: finalState, bad: terminal === 'failed' }]
  const stateText = { done: 'done', current: 'in progress', todo: 'not yet' }
  return (
    <ol aria-label="Transfer progress" data-testid="lifecycle" className="mx-auto mt-5 grid max-w-md grid-cols-2 gap-2 text-left text-xs sm:grid-cols-4">
      {all.map((s) => (
        <li key={s.key} data-state={s.state} className={`rounded-xl px-3 py-2 font-semibold ring-1 ${s.state === 'done' ? (s.bad ? 'bg-red-50 text-red-700 ring-red-100' : 'bg-brand-50 text-brand-700 ring-brand-100') : s.state === 'current' ? 'bg-blue-50 text-blue-700 ring-blue-100' : 'bg-slate-50 text-ink-400 ring-slate-100'}`}>
          <span className="block">{s.label}</span>
          <span className="block text-[10px] font-bold uppercase opacity-80">{stateText[s.state]}</span>
        </li>
      ))}
    </ol>
  )
}

// ---------- receipt ----------
function ReceiptRow({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="text-ink-500">{label}</dt>
      <dd className="min-w-0 break-all text-right font-bold">{children}</dd>
    </div>
  )
}

export function BankReceipt({ tx, onSendAgain }) {
  const toast = useToast()
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  async function share() {
    const text = `NairaFlow bank transfer ${tx.reference}: ${tx.amountKobo === null ? '' : formatNaira(tx.amountKobo)} to ${tx.accountName || 'recipient'}`
    try {
      await navigator.share({ title: 'NairaFlow receipt', text })
    } catch (e) {
      if (e?.name !== 'AbortError') toast.error("Couldn't open the share sheet. Use Copy instead.")
    }
  }
  const lines = tx.lines.length ? tx.lines : tx.feeKobo === null ? [] : [{ label: 'Fee', kobo: tx.feeKobo }]
  return (
    <div className="flex flex-col items-center py-4 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-brand-100 text-brand-600"><CircleCheck className="h-9 w-9" aria-hidden="true" /></span>
      <h2 className="mt-4 text-2xl font-extrabold text-royal-900">Transfer successful</h2>
      <p className="mt-1 text-sm text-ink-500">Confirmed by NairaFlow. Keep this receipt for your records.</p>
      <section id="receipt" aria-label="Transfer receipt" className="mt-6 w-full max-w-md rounded-2xl bg-slate-50 p-4 text-left ring-1 ring-slate-100">
        <dl className="divide-y divide-slate-200/70">
          <ReceiptRow label="Reference"><span data-testid="receipt-reference">{tx.reference || '—'}</span></ReceiptRow>
          {tx.sessionId && <ReceiptRow label="Session ID"><span data-testid="receipt-session">{tx.sessionId}</span></ReceiptRow>}
          <ReceiptRow label="Bank">{tx.bankName || '—'}</ReceiptRow>
          <ReceiptRow label="Account name">{tx.accountName || '—'}</ReceiptRow>
          <ReceiptRow label="Account number"><span data-testid="receipt-account">{tx.accountNumber ? maskAccount(tx.accountNumber) : '—'}</span></ReceiptRow>
          <ReceiptRow label="Amount">{tx.amountKobo === null ? '—' : formatNaira(tx.amountKobo)}</ReceiptRow>
          {lines.map((l, i) => <ReceiptRow key={`${l.label}-${i}`} label={l.label}>{formatNaira(l.kobo)}</ReceiptRow>)}
          <ReceiptRow label="Total debited">{tx.totalKobo === null ? '—' : formatNaira(tx.totalKobo)}</ReceiptRow>
          {tx.narration && <ReceiptRow label="Narration">{tx.narration}</ReceiptRow>}
          <ReceiptRow label="Date">{formatLagosDateTime(tx.createdAt) || '—'}</ReceiptRow>
          <ReceiptRow label="Status">Successful</ReceiptRow>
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

// ---------- result ----------
const ReportLink = ({ reference }) => <Link to={reportProblemPath(reference)} className="btn-outline">Report a problem</Link>

/**
 * What the user sees after Confirm. The status is ONLY what the backend reported. `longWait` (we have been waiting a
 * while) adds the auto-reversal guarantee and a "Report a problem" link; it never changes the status.
 */
export function BankResultView({ phase, tx, polling, longWait, onCheckAgain, onAuthorize, onSendAgain, onRestartPolling }) {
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
  if (status === 'successful') return <BankReceipt tx={tx} onSendAgain={onSendAgain} />
  const ref = tx?.reference
  const refLine = ref && <span className="block text-xs">Ref: {ref}</span>
  if (status === 'failed' || status === 'reversed') {
    const failed = status === 'failed'
    return (
      <div data-testid={failed ? 'result-failed' : 'result-reversed'}>
        <Banner tone={failed ? 'red' : 'violet'} icon={failed ? TriangleAlert : RotateCcw} title={failed ? 'Transfer failed' : 'Transfer reversed'}>
          <p>{failed ? tx.failureReason || "The bank transfer didn't go through." : 'This transfer was reversed.'} {refLine}</p>
          <p className="mt-1" data-testid="refund-text">
            {tx.refunded ? 'The money has been returned to your wallet.' : 'If any amount was debited, it is returned to your wallet automatically. Check your balance or transactions shortly.'}
          </p>
        </Banner>
        <LifecycleSteps status={status} refunded={tx.refunded} />
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button onClick={onSendAgain}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Send again</Button>
          <ReportLink reference={ref} />
        </div>
      </div>
    )
  }
  if (status === 'pending_authorization') {
    return (
      <div data-testid="result-authorize">
        <Banner tone="amber" icon={Clock} title="Authorization needed"><p>Enter your PIN or code to approve this transfer. Nothing is sent until you do.</p></Banner>
        <LifecycleSteps status={status} />
        <div className="mt-5 flex justify-center"><Button onClick={onAuthorize}>Authorize transfer</Button></div>
      </div>
    )
  }
  const slow = longWait || polling?.isSlow
  return (
    <div data-testid="result-processing">
      <Banner tone="blue" icon={polling?.isSlow ? Clock : Loader2} spin={!polling?.isSlow} title={polling?.isSlow ? 'Still processing' : 'Processing your transfer'}>
        <p>{polling?.isSlow ? "This is taking longer than usual. You don't need to wait here: we'll notify you as soon as it completes." : 'Your transfer is on its way to the bank. This page updates by itself.'} {refLine}</p>
        {slow && <p data-testid="reversal-guarantee" className="mt-2 font-semibold text-ink-700">Your money is protected: if the bank doesn't complete this transfer, the full amount is reversed to your wallet automatically.</p>}
      </Banner>
      <LifecycleSteps status={status || 'processing'} />
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {polling?.isSlow && <Button variant="outline" onClick={onRestartPolling}>Check again</Button>}
        {slow && <ReportLink reference={ref} />}
        <Link to="/dashboard/transactions" className="btn-outline">View transactions</Link>
      </div>
    </div>
  )
}

// ---------- saved beneficiaries ----------
export function BeneficiariesCard({ data, onPick, disabled }) {
  const { items, isLoading, isError, error, supported, refetch, isFetching, remove } = data
  const toast = useToast()
  const [toRemove, setToRemove] = useState(null)
  useEffect(() => { if (!supported) setToRemove(null) }, [supported])
  if (!supported) return null // the backend has no saved-accounts feature: hide it, never fake it
  async function confirmRemove() {
    try {
      await remove.mutateAsync(toRemove.id)
      toast.success('Saved account removed')
      setToRemove(null)
    } catch (e) {
      toast.error(getErrorMessage(e))
    }
  }
  return (
    <Card className="!p-5" aria-labelledby="bene-title">
      <CardTitle icon={UsersRound}><span id="bene-title">Saved accounts</span></CardTitle>
      {isLoading ? (
        <SkeletonRows rows={3} className="mt-4" />
      ) : isError ? (
        <div role="alert" className="mt-4 text-sm"><p className="text-ink-500">{getErrorMessage(error)}</p><Button variant="outline" className="mt-3" onClick={refetch} loading={isFetching}>Retry</Button></div>
      ) : items.length === 0 ? (
        <EmptyState title="No saved accounts yet" description="Tick “Save this account” on your next transfer to find it here." className="!py-6" />
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {items.map((b, i) => (
            <li key={b.id} className="flex items-center gap-1">
              <button type="button" disabled={disabled} onClick={() => onPick(b)} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-xl py-3 text-left transition hover:bg-slate-50/80 disabled:opacity-60 sm:px-1">
                <Initials text={b.initials} i={i} className="h-11 w-11 text-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{b.accountName}</span>
                  <span className="block truncate text-xs text-ink-500">{b.bankName || 'Bank'} · {maskAccount(b.accountNumber)}</span>
                </span>
              </button>
              <button type="button" onClick={() => setToRemove(b)} aria-label={`Remove ${b.accountName}`} className="rounded-full p-2 text-ink-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={Boolean(toRemove)} title="Remove saved account?" description={toRemove ? `${toRemove.accountName} (${maskAccount(toRemove.accountNumber)}) will be removed from your saved accounts.` : ''} confirmLabel="Remove" destructive loading={remove.isPending} onConfirm={confirmRemove} onCancel={() => setToRemove(null)} />
    </Card>
  )
}

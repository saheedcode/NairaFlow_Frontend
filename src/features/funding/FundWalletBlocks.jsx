import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowDownToLine, Banknote, Clock, FlaskConical, History, Landmark, Loader2, Plus, RefreshCw, Share2, ShieldCheck, Smartphone } from 'lucide-react'
import { Card, CardTitle } from '../../components/dashboard/ui.jsx'
import { Button, CopyButton, EmptyState, ErrorState, Input, Modal, Skeleton, SkeletonRows, StatusPill, useToast } from '../../components/ui/index.js'
import { useIdempotentSubmit } from '../../hooks/useIdempotentSubmit.js'
import { createFundingAccount } from '../../lib/api/wallet.js'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { formatNaira } from '../../lib/money.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { keys } from '../../lib/queryKeys.js'
import { useKycBlock } from '../dashboard/useDashboardData.js'
import { FUNDING_FILTERS } from './adapters.js'

// ---------- account details ----------
const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function'

function shareText(a) {
  return `Fund my NairaFlow wallet by bank transfer:\nBank: ${a.bankName || '—'}\nAccount number: ${a.number}\nAccount name: ${a.accountName || '—'}`
}

function ShareButton({ account }) {
  const toast = useToast()
  if (!canShare()) return null
  async function share() {
    try {
      await navigator.share({ title: 'NairaFlow funding account', text: shareText(account) })
    } catch (e) {
      if (e?.name !== 'AbortError') toast.error("Couldn't open the share sheet. Use Copy instead.") // AbortError = user closed it
    }
  }
  return (
    <Button variant="outline" onClick={share} className="!px-4 !py-2.5 text-sm">
      <Share2 className="h-4 w-4" aria-hidden="true" /> Share details
    </Button>
  )
}

function Detail({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-bold uppercase tracking-wide text-ink-500">{label}</dt>
      <dd className="mt-0.5 truncate font-bold text-royal-900">{children || '—'}</dd>
    </div>
  )
}

/** One account: bank, name, number (large) with Copy and Share. Copy confirms through a toast and the button text. */
function AccountDetails({ account, heading }) {
  const toast = useToast()
  return (
    <div data-testid="funding-account" className="rounded-2xl bg-gradient-to-br from-brand-50 to-sky-50 p-4 ring-1 ring-brand-100 sm:p-5">
      {heading && <p className="mb-3 font-extrabold text-royal-900">{heading}</p>}
      <dl className="grid gap-4 sm:grid-cols-2">
        <Detail label="Bank">{account.bankName}</Detail>
        <Detail label="Account name">{account.accountName}</Detail>
      </dl>
      <div className="mt-4">
        <p className="text-xs font-bold uppercase tracking-wide text-ink-500" id={`acct-${account.id}`}>Account number</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span aria-labelledby={`acct-${account.id}`} data-testid="funding-account-number" className="text-3xl font-extrabold tabular-nums tracking-wider text-royal-900 sm:text-4xl">{account.number}</span>
          <CopyButton
            value={account.number}
            label="Copy account number"
            className="!bg-white !px-3 !py-2 shadow-sm"
            onResult={(ok) => (ok ? toast.success('Account number copied') : toast.error("Couldn't copy. Select the number and copy it manually."))}
          />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2"><ShareButton account={account} /></div>
    </div>
  )
}

function PanelLoading() {
  return (
    <div aria-busy="true" className="space-y-3">
      <Skeleton className="h-5 w-1/3" /><Skeleton className="h-9 w-2/3" /><Skeleton className="h-5 w-1/2" />
      <span className="sr-only" role="status">Loading your funding account…</span>
    </div>
  )
}

/** Shows the dedicated account for every state: loading, error, pending, slow, unavailable, active. */
export function FundingAccountCard({ funding, isMerchant, frozen, isMock, onCreate }) {
  const { account, isLoading, isError, error, isFetching, refetch, slow, refresh } = funding
  let body
  if (frozen) {
    body = <p className="mt-4 text-sm text-ink-700">Funding is unavailable while your wallet is frozen. Please don't transfer money to this account until support unfreezes it.</p>
  } else if (isLoading) {
    body = <div className="mt-4"><PanelLoading /></div>
  } else if (isError || !account) {
    body = <ErrorState error={error} title="Couldn't load your funding account" onRetry={refetch} retrying={isFetching} className="!py-6" />
  } else if (account.state === 'pending') {
    body = (
      <div className="mt-4 flex flex-col items-center rounded-2xl bg-amber-50 px-4 py-8 text-center ring-1 ring-amber-100" role="status" aria-live="polite" data-testid="funding-pending">
        {slow ? <Clock className="h-8 w-8 text-amber-600" aria-hidden="true" /> : <Loader2 className="h-8 w-8 animate-spin text-amber-600 motion-reduce:animate-none" aria-hidden="true" />}
        <p className="mt-3 font-extrabold text-amber-900">{slow ? 'This is taking longer than usual' : 'Your account is being prepared'}</p>
        <p className="mt-1 max-w-sm text-sm text-amber-900/80">
          {slow ? "We're still setting up your account. You can check again now, or come back in a few minutes. We'll notify you when it's ready." : 'This usually takes a few seconds. This page updates by itself.'}
        </p>
        {slow && <Button variant="outline" className="mt-4" onClick={refresh} loading={isFetching}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Check again</Button>}
      </div>
    )
  } else if (account.state === 'unavailable') {
    body = (
      <div className="mt-4" data-testid="funding-unavailable">
        <ErrorState title="Funding account unavailable" error={{ code: 'funding_unavailable', serverMessage: account.reason || 'We could not set up your funding account right now. Please try again.' }} onRetry={refresh} retrying={isFetching} className="!py-6" />
      </div>
    )
  } else if (isMerchant) {
    body = (
      <ul className="mt-4 space-y-3">
        {account.accounts.map((a) => <li key={a.id}><AccountDetails account={a} heading={a.label || 'Collection account'} /></li>)}
      </ul>
    )
  } else {
    body = <div className="mt-4"><AccountDetails account={account.primary} /></div>
  }

  return (
    <Card id="funding-account" aria-labelledby="funding-title">
      <CardTitle
        icon={Landmark}
        action={isMerchant && account?.canCreate && !frozen ? <Button variant="outline" onClick={onCreate} className="!px-3 !py-1.5 text-sm"><Plus className="h-4 w-4" aria-hidden="true" /> Create account</Button> : null}
      >
        <span id="funding-title">{isMerchant ? 'Your virtual accounts' : 'Your funding account'}</span>
      </CardTitle>
      {isMock && !frozen && (
        <p data-testid="funding-test-note" className="mt-3 flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-900 ring-1 ring-violet-100">
          <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" /> Test account: no real money. Transfers here are simulated.
        </p>
      )}
      {body}
    </Card>
  )
}

// ---------- instructions + limits ----------
const STEPS = [
  { icon: Smartphone, title: 'Open any bank app', note: 'Use any Nigerian bank app, USSD or internet banking.' },
  { icon: Banknote, title: 'Transfer to this account', note: 'Send any amount within your limits to the account number shown.' },
  { icon: ArrowDownToLine, title: 'We credit you automatically', note: 'Your wallet is credited once the bank confirms. No screenshots or manual confirmation needed.' },
]

export function HowItWorks() {
  return (
    <Card>
      <CardTitle icon={ShieldCheck}>How funding works</CardTitle>
      <ol className="mt-3 space-y-3">
        {STEPS.map(({ icon: Icon, title, note }, i) => (
          <li key={title} className="flex items-start gap-3.5 rounded-2xl bg-slate-50/70 p-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-600"><Icon className="h-5 w-5" aria-hidden="true" /></span>
            <span className="min-w-0 leading-tight"><span className="block font-bold">{i + 1}. {title}</span><span className="mt-1 block text-sm text-ink-500">{note}</span></span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

export function LimitsCard() {
  const { kyc, isLoading } = useKycBlock()
  const rows = kyc ? [['Max wallet balance', kyc.maxBalanceKobo], ['Per transaction', kyc.perTransactionKobo], ['Remaining today', kyc.dailyRemainingKobo]].filter(([, v]) => v !== null) : []
  return (
    <Card aria-labelledby="limits-title">
      <CardTitle icon={ShieldCheck}><span id="limits-title">Your limits</span></CardTitle>
      {isLoading ? (
        <div className="mt-4 space-y-3" aria-busy="true"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /><span className="sr-only" role="status">Loading…</span></div>
      ) : (
        <>
          {rows.length > 0 ? (
            <dl className="mt-2 divide-y divide-slate-100">
              {rows.map(([label, kobo]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 py-2"><dt className="text-sm text-ink-500">{label}</dt><dd className="font-extrabold">{formatNaira(kobo)}</dd></div>
              ))}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-ink-500">Your limits depend on your verification tier. Transfers above them are declined by the bank rails.</p>
          )}
          <p className="mt-3 text-sm text-ink-500">
            Need higher limits? <Link to="/dashboard/kyc" className="font-bold text-royal hover:underline">Upgrade your verification tier</Link>.
          </p>
        </>
      )}
    </Card>
  )
}

// ---------- funding history ----------
function HistoryRow({ item }) {
  const pending = item.status === 'pending'
  const amount = item.amountKobo === null ? '—' : `+${formatNaira(item.amountKobo)}`
  const date = formatLagosDateTime(item.createdAt)
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">Wallet funding</span>
        <span className="block truncate text-xs text-ink-500">Ref: {item.reference || '—'}{item.providerReference ? ` · Provider: ${item.providerReference}` : ''}</span>
        <span className="block text-xs text-ink-500">{date}</span>
        {pending && <span className="mt-1 block text-xs font-semibold text-amber-800">Waiting for confirmation from the bank</span>}
      </span>
      <span className="flex flex-col items-end gap-1.5">
        <span className={`whitespace-nowrap font-extrabold ${item.status === 'successful' ? 'text-brand-600' : 'text-ink-700'}`}>{amount}</span>
        <StatusPill status={item.status} />
      </span>
    </>
  )
  const cls = `flex items-start gap-3 rounded-2xl p-3 ring-1 ${pending ? 'bg-amber-50/70 ring-amber-100' : 'bg-slate-50/70 ring-slate-100'}`
  return item.transactionReference ? (
    <Link to={`/dashboard/transactions?reference=${encodeURIComponent(item.transactionReference)}`} className={`${cls} transition hover:bg-blue-50/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-royal`} aria-label={`Funding ${item.reference}, ${amount}, ${item.status}. View transaction`}>{inner}</Link>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

export function FundingHistory({ history, status, onStatusChange }) {
  const { items, isLoading, isError, error, refetch, isFetching, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } = history
  const filterLabel = FUNDING_FILTERS.find((f) => f.value === status)?.label.toLowerCase()
  return (
    <Card aria-labelledby="history-title">
      <CardTitle icon={History}><span id="history-title">Funding history</span></CardTitle>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {FUNDING_FILTERS.map((f) => (
          <button
            key={f.value || 'all'}
            type="button"
            aria-pressed={status === f.value}
            onClick={() => onStatusChange(f.value)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition ${status === f.value ? 'bg-royal-900 text-white' : 'bg-slate-100 text-ink-700 hover:bg-slate-200'}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="mt-4" aria-live="polite">
        {isLoading ? (
          <SkeletonRows rows={4} />
        ) : isError && items.length === 0 ? (
          <ErrorState error={error} title="Couldn't load funding history" onRetry={refetch} retrying={isFetching} className="!py-6" />
        ) : items.length === 0 ? (
          <EmptyState
            icon={ArrowDownToLine}
            title={status ? `No ${filterLabel} funding` : 'No funding yet'}
            description={status ? 'Try another filter.' : 'Transfers to your funding account will show up here.'}
            action={status ? <Button variant="outline" onClick={() => onStatusChange('')}>Show all</Button> : null}
          />
        ) : (
          <>
            <ul className="space-y-2.5">{items.map((it) => <li key={it.key}><HistoryRow item={it} /></li>)}</ul>
            {isFetchNextPageError && <p role="alert" className="mt-3 text-sm font-semibold text-red-600">Couldn't load more. Try again.</p>}
            {hasNextPage && (
              <div className="mt-4 text-center"><Button variant="outline" onClick={() => fetchNextPage()} loading={isFetchingNextPage}>Load more</Button></div>
            )}
          </>
        )}
      </div>
    </Card>
  )
}

// ---------- merchant: create another virtual account ----------
const LABEL_MIN = 3
const LABEL_MAX = 40

export function CreateAccountModal({ open, onClose }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [label, setLabel] = useState('')
  const [clientError, setClientError] = useState('')
  const inputRef = useRef(null)
  const { submit, status, error, reset, isBusy } = useIdempotentSubmit((values, opts) => createFundingAccount(values, opts))

  const confirming = status === 'confirming'
  const fieldError = clientError || error?.fields?.label || ''
  const formError = status === 'error' && !error?.fields?.label ? getErrorMessage(error) : ''

  function close() {
    if (isBusy) return
    setLabel('')
    setClientError('')
    reset()
    onClose()
  }

  async function onSubmit(e) {
    e.preventDefault()
    const clean = label.trim().replace(/\s+/g, ' ')
    if (clean.length < LABEL_MIN || clean.length > LABEL_MAX) {
      setClientError(`Enter a label of ${LABEL_MIN} to ${LABEL_MAX} characters.`)
      return
    }
    setClientError('')
    const out = await submit({ label: clean }) // same values on retry -> same Idempotency-Key
    if (out.ok) {
      await qc.invalidateQueries({ queryKey: keys.fundingAccount() })
      toast.success('Virtual account created')
      setLabel('')
      reset()
      onClose()
    }
  }

  return (
    <Modal open={open} onClose={close} dismissible={!isBusy} initialFocusRef={inputRef} title="Create virtual account" description="Give it a label so you can tell your collection accounts apart.">
      <form onSubmit={onSubmit} noValidate>
        <Input
          ref={inputRef}
          label="Account label"
          value={label}
          maxLength={LABEL_MAX}
          placeholder="e.g. Shop payments"
          onChange={(e) => { setLabel(e.target.value); setClientError('') }}
          error={fieldError}
          disabled={isBusy}
          required
        />
        {confirming && (
          <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 ring-1 ring-amber-100">
            Confirming… we couldn't reach the server, so we're checking whether your account was created. Please don't submit again.
          </p>
        )}
        {formError && <p role="alert" className="mt-3 text-sm font-semibold text-red-600">{formError}</p>}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={close} disabled={isBusy}>Cancel</Button>
          <Button type="submit" loading={isBusy} loadingText={confirming ? 'Confirming…' : 'Creating…'}>Create account</Button>
        </div>
      </form>
    </Modal>
  )
}

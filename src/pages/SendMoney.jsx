import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ContactRound, MessageSquare, Send } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card } from '../components/dashboard/ui.jsx'
import { Button, EmptyState, Field, MoneyInput } from '../components/ui/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useIdempotentSubmit } from '../hooks/useIdempotentSubmit.js'
import { useInvalidateAfterMoneyAction } from '../hooks/useInvalidateAfterMoneyAction.js'
import { useTransactionPolling } from '../hooks/useTransactionPolling.js'
import { createTransfer, quoteTransfer } from '../lib/api/transfers.js'
import { ApiError } from '../lib/api/errors.js'
import { formatNaira, parseNairaToKobo } from '../lib/money.js'
import { isTerminalStatus } from '../lib/statuses.js'
import { useKycBlock, useWalletBlock } from '../features/dashboard/useDashboardData.js'
import { NOTE_MAX, amountIssue, cleanNote, normalizeQuote, normalizeTransfer } from '../features/send/adapters.js'
import SendShell, { MethodPicker, Step } from '../features/send/SendLayout.jsx'
import SendBank from '../features/bank/SendBank.jsx'
import { useRecentTransfers, useResolveRecipient } from '../features/send/useSendData.js'
import { ErrorWithAction, QuoteConfirmModal, RecentRecipients, RecipientStatus, ResultView, StepUpModal } from '../features/send/SendBlocks.jsx'
import { WALLET_ROLES } from '../routes/nav.js'
import { roleHome } from '../routes/roles.js'

const AUTO_CHECK_MS = 5000
const AUTO_CHECK_MAX = 8

function SendWallet({ onMethod }) {
  const { wallet } = useWalletBlock()
  const { kyc } = useKycBlock()
  const frozen = Boolean(wallet?.frozen)
  const invalidate = useInvalidateAfterMoneyAction()
  const recent = useRecentTransfers()

  const [identifierText, setIdentifierText] = useState('')
  const [amountText, setAmountText] = useState('')
  const [noteText, setNoteText] = useState('')
  const [touched, setTouched] = useState(false)
  const [quote, setQuote] = useState(null)
  const [quoting, setQuoting] = useState(false)
  const [quoteError, setQuoteError] = useState(null)
  const [quoteNotice, setQuoteNotice] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [stage, setStage] = useState('form') // form | result
  const [stepUpOpen, setStepUpOpen] = useState(false)
  const lastValues = useRef(null)
  const autoChecks = useRef(0)
  const idRef = useRef(null)

  const resolve = useResolveRecipient(identifierText)
  const { submit, reset, status: submitStatus, result, error: submitError, isBusy } = useIdempotentSubmit((values, opts) => createTransfer(values, opts))

  const parsed = parseNairaToKobo(amountText)
  const kobo = parsed.kobo
  const issue = amountIssue(kobo, wallet, kyc)
  const note = cleanNote(noteText)
  const canContinue = !frozen && resolve.state === 'found' && kobo !== null && !issue && !quoting

  // ---------- quote ----------
  const requestQuote = useCallback(
    async ({ notice = '' } = {}) => {
      if (kobo === null || !resolve.recipient) return false
      setQuoting(true)
      setQuoteError(null)
      try {
        const q = normalizeQuote(await quoteTransfer({ recipient: resolve.recipient.identifier, amount_kobo: kobo, ...(note ? { note } : {}) }))
        if (!q) throw new ApiError({ status: 502, code: 'server_error' }) // incomplete quote: never show a half-known fee
        setQuote(q)
        setQuoteNotice(notice)
        setConfirmOpen(true)
        return true
      } catch (err) {
        setQuoteError(err)
        return false
      } finally {
        setQuoting(false)
      }
    },
    [kobo, note, resolve.recipient]
  )

  // ---------- submit ----------
  const confirmSend = useCallback(async () => {
    if (!quote || !resolve.recipient) return
    const values = { recipient: resolve.recipient.identifier, amount_kobo: quote.amountKobo, ...(note ? { note } : {}), ...(quote.quoteId ? { quote_id: quote.quoteId } : {}) }
    lastValues.current = values
    autoChecks.current = 0
    const out = await submit(values)
    if (out.ok) {
      setConfirmOpen(false)
      setStage('result')
    } else if (out.confirming) {
      setConfirmOpen(false)
      setStage('result')
    } else if (out.error?.code === 'quote_expired') {
      await requestQuote({ notice: 'That quote expired. The amounts below are updated, so please review and confirm again.' })
    }
  }, [note, quote, requestQuote, resolve.recipient, submit])

  // Unknown outcome (timeout / network): re-ask with the SAME key a few times; the backend replays the original result.
  const confirming = submitStatus === 'confirming'
  useEffect(() => {
    if (!confirming || autoChecks.current >= AUTO_CHECK_MAX) return undefined
    const t = setTimeout(() => {
      autoChecks.current += 1
      if (lastValues.current) submit(lastValues.current)
    }, AUTO_CHECK_MS)
    return () => clearTimeout(t)
  }, [confirming, submit, submitError])

  // ---------- result + polling ----------
  const created = normalizeTransfer(result)
  const reference = created?.reference || ''
  const needsPolling = stage === 'result' && Boolean(reference) && !isTerminalStatus(created?.status)
  const polling = useTransactionPolling(reference, { enabled: needsPolling })
  const tx = normalizeTransfer(result, polling.transaction) // polled data wins; status is only ever the backend's
  const txStatus = tx?.status || ''
  const settled = useRef('')
  useEffect(() => {
    if (stage === 'result' && isTerminalStatus(txStatus) && settled.current !== reference) {
      settled.current = reference
      invalidate() // wallet, transactions (recents), KYC limits, notifications
    }
  }, [stage, txStatus, reference, invalidate])

  // The backend can ask for a PIN/OTP: open the prompt once per transfer, and let the user reopen it from the result screen.
  const askedFor = useRef('')
  useEffect(() => {
    if (stage === 'result' && txStatus === 'pending_authorization' && reference && askedFor.current !== reference) {
      askedFor.current = reference
      setStepUpOpen(true)
    }
  }, [stage, txStatus, reference])

  const phase = stage === 'result' && !result && confirming ? 'confirming' : 'result'
  const showResult = stage === 'result' && (Boolean(result) || confirming)

  function sendAgain() {
    reset() // fresh Idempotency-Key for the next intent
    setIdentifierText('')
    setAmountText('')
    setNoteText('')
    setTouched(false)
    setQuote(null)
    setQuoteError(null)
    setQuoteNotice('')
    setStage('form')
    lastValues.current = null
    settled.current = ''
    requestAnimationFrame(() => idRef.current?.focus())
  }

  function pick(r) {
    setIdentifierText(r.identifier)
    idRef.current?.focus()
  }

  const submitErrorShown = submitStatus === 'error' && submitError?.code !== 'quote_expired' ? submitError : null

  return (
    <SendShell
      subtitle="Send money to any NairaFlow wallet instantly, with the fee shown before you confirm."
      frozen={frozen}
      side={<RecentRecipients recent={recent} onPick={pick} disabled={showResult || frozen} />}
      extra={
        <QuoteConfirmModal
          open={confirmOpen && stage === 'form'}
          quote={quote}
          recipient={resolve.recipient}
          balanceKobo={wallet?.balanceKobo ?? null}
          note={note}
          notice={quoteNotice}
          error={submitErrorShown}
          busy={isBusy}
          requoting={quoting}
          onConfirm={confirmSend}
          onCancel={() => { if (!isBusy) { setConfirmOpen(false); reset() } }}
          onRefresh={() => requestQuote()}
        />
      }
    >
        <Card className="sm:!p-7" aria-live="polite">
          {showResult ? (
            <>
              <ResultView
                phase={phase}
                tx={tx}
                polling={polling}
                onCheckAgain={() => lastValues.current && submit(lastValues.current)}
                onAuthorize={() => setStepUpOpen(true)}
                onSendAgain={sendAgain}
                onRestartPolling={polling.restart}
              />
              <StepUpModal
                open={stepUpOpen}
                reference={reference}
                onClose={() => setStepUpOpen(false)}
                onAuthorized={() => { setStepUpOpen(false); polling.restart() }}
              />
            </>
          ) : (
            <form
              noValidate
              className="space-y-7"
              onSubmit={(e) => {
                e.preventDefault()
                if (canContinue) requestQuote()
              }}
            >
              <div className="space-y-4">
                <Step n={1}>Choose how to send</Step>
                <MethodPicker method="wallet" onChange={onMethod} />
              </div>

              <div className="space-y-4">
                <Step n={2}>Who are you sending to?</Step>
                <Field label="Recipient" hint="Wallet number, phone number or email">
                  {(p) => (
                    <div className="field">
                      <ContactRound className="h-5 w-5 shrink-0 text-royal" aria-hidden="true" />
                      <input ref={idRef} {...p} value={identifierText} onChange={(e) => setIdentifierText(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="e.g. 0123456789, 0803… or name@email.com" disabled={frozen} />
                    </div>
                  )}
                </Field>
                <RecipientStatus resolve={resolve} />
              </div>

              <div className="space-y-4">
                <Step n={3}>Amount</Step>
                <div className="grid gap-4 sm:grid-cols-[1fr_1fr]">
                  <div>
                    <MoneyInput
                      label="Amount"
                      value={amountText}
                      onChange={(text) => setAmountText(text)}
                      onBlur={() => setTouched(true)}
                      showErrors={touched}
                      error={issue ? issue.text : undefined}
                      hint={wallet?.balanceKobo != null ? `Available: ${formatNaira(wallet.balanceKobo)}` : undefined}
                      disabled={frozen}
                    />
                    {issue && (issue.code === 'insufficient_funds' ? <Link to="/dashboard/virtual" className="mt-1.5 inline-block text-xs font-bold text-royal underline">Fund wallet</Link> : <Link to="/dashboard/kyc" className="mt-1.5 inline-block text-xs font-bold text-royal underline">Upgrade your tier</Link>)}
                  </div>
                  <Field label={<>Note <span className="font-medium text-ink-500">(optional)</span></>}>
                    {(p) => (
                      <div className="field">
                        <MessageSquare className="h-5 w-5 shrink-0 text-royal" aria-hidden="true" />
                        <input {...p} maxLength={NOTE_MAX} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="e.g. For lunch" disabled={frozen} />
                      </div>
                    )}
                  </Field>
                </div>
              </div>

              {quoteError && <ErrorWithAction error={quoteError} />}
              <Button type="submit" className="w-full !rounded-xl !py-4 text-base" disabled={!canContinue} loading={quoting} loadingText="Getting your quote…">
                Review transfer <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
              {!frozen && !canContinue && <p className="-mt-3 text-center text-xs text-ink-500">Enter a verified recipient and an amount to continue.</p>}
            </form>
          )}
        </Card>
    </SendShell>
  )
}

export default function SendMoney() {
  const { role } = useAuth()
  const [method, setMethod] = useState('wallet') // wallet | bank (in memory only)
  return (
    <DashboardLayout>
      {WALLET_ROLES.includes(role) ? (
        method === 'bank' ? <SendBank onMethod={setMethod} /> : <SendWallet onMethod={setMethod} />
      ) : (
        <div className="mx-auto max-w-xl">
          <h1 className="sr-only">Send Money</h1>
          <EmptyState icon={Send} title="This page is for wallet accounts" description="Your account type doesn't have a wallet to send from." action={<Link to={roleHome(role)} className="btn-primary">Go to my home</Link>} />
        </div>
      )}
    </DashboardLayout>
  )
}

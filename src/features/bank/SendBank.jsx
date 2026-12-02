import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, Hash, MessageSquare } from 'lucide-react'
import { Card } from '../../components/dashboard/ui.jsx'
import { Button, Field, MoneyInput, useToast } from '../../components/ui/index.js'
import { useIdempotentSubmit } from '../../hooks/useIdempotentSubmit.js'
import { useInvalidateAfterMoneyAction } from '../../hooks/useInvalidateAfterMoneyAction.js'
import { useTransactionPolling } from '../../hooks/useTransactionPolling.js'
import { createBankTransfer, quoteBankTransfer } from '../../lib/api/banks.js'
import { ApiError } from '../../lib/api/errors.js'
import { formatNaira, parseNairaToKobo } from '../../lib/money.js'
import { isTerminalStatus } from '../../lib/statuses.js'
import { useKycBlock, useWalletBlock } from '../dashboard/useDashboardData.js'
import { NOTE_MAX, amountIssue, cleanNote } from '../send/adapters.js'
import SendShell, { MethodPicker, Step } from '../send/SendLayout.jsx'
import { ErrorWithAction, StepUpModal } from '../send/SendBlocks.jsx'
import { Link } from 'react-router-dom'
import { digitsOnly, isAccountNumber, normalizeBankQuote, normalizeBankTransfer, readRecentBankCodes, rememberBankCode } from './adapters.js'
import { useBanks, useBeneficiaries, useResolveAccount, useRouteHealth } from './useBankData.js'
import { AccountStatus, BankPicker, BankQuoteModal, BankResultView, BeneficiariesCard, RouteNotice } from './BankBlocks.jsx'

const AUTO_CHECK_MS = 5000
const AUTO_CHECK_MAX = 8
const LONG_WAIT_MS = 30_000 // after this long "processing", show the auto-reversal guarantee and "Report a problem"

/** Outbound bank (NIP) transfer: bank -> account number -> confirmed account name -> amount -> backend quote -> idempotent send. */
export default function SendBank({ onMethod }) {
  const { wallet } = useWalletBlock()
  const { kyc } = useKycBlock()
  const frozen = Boolean(wallet?.frozen)
  const invalidate = useInvalidateAfterMoneyAction()
  const toast = useToast()
  const saveId = useId()
  const bankData = useBanks()
  const beneficiaries = useBeneficiaries()

  const [bank, setBank] = useState(null)
  const [accountText, setAccountText] = useState('')
  const [confirmedKey, setConfirmedKey] = useState('')
  const [amountText, setAmountText] = useState('')
  const [narrationText, setNarrationText] = useState('')
  const [saveAccount, setSaveAccount] = useState(false)
  const [touched, setTouched] = useState(false)
  const [quote, setQuote] = useState(null)
  const [quoting, setQuoting] = useState(false)
  const [quoteError, setQuoteError] = useState(null)
  const [quoteNotice, setQuoteNotice] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [stage, setStage] = useState('form') // form | result
  const [stepUpOpen, setStepUpOpen] = useState(false)
  const [longWait, setLongWait] = useState(false)
  const [recentCodes, setRecentCodes] = useState(() => readRecentBankCodes())
  const lastValues = useRef(null)
  const snapshot = useRef(null) // what the user chose, as receipt fallback
  const autoChecks = useRef(0)

  const account = digitsOnly(accountText)
  const resolve = useResolveAccount(bank?.code, account)
  const health = useRouteHealth(bank?.code)
  const currentKey = bank && isAccountNumber(account) ? `${bank.code}:${account}` : ''
  const nameConfirmed = resolve.state === 'found' && confirmedKey === currentKey && currentKey !== ''
  const { submit, reset, status: submitStatus, result, error: submitError, isBusy } = useIdempotentSubmit((values, opts) => createBankTransfer(values, opts))

  const kobo = parseNairaToKobo(amountText).kobo
  const issue = amountIssue(kobo, wallet, kyc)
  const narration = cleanNote(narrationText)
  const blocked = health.level === 'unavailable'
  const canContinue = !frozen && !blocked && nameConfirmed && kobo !== null && !issue && !quoting

  // ---------- quote ----------
  const requestQuote = useCallback(
    async ({ notice = '' } = {}) => {
      if (kobo === null || !resolve.account || !bank) return false
      setQuoting(true)
      setQuoteError(null)
      try {
        const q = normalizeBankQuote(
          await quoteBankTransfer({ bank_code: bank.code, account_number: account, account_name: resolve.account.accountName, amount_kobo: kobo, ...(narration ? { narration } : {}) })
        )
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
    [account, bank, kobo, narration, resolve.account]
  )

  // ---------- submit ----------
  const confirmSend = useCallback(async () => {
    if (!quote || !resolve.account || !bank) return
    const values = { bank_code: bank.code, account_number: account, account_name: resolve.account.accountName, amount_kobo: quote.amountKobo, ...(narration ? { narration } : {}), ...(quote.quoteId ? { quote_id: quote.quoteId } : {}) }
    lastValues.current = values
    snapshot.current = { bankName: bank.name, accountName: resolve.account.accountName, accountNumber: account, narration }
    autoChecks.current = 0
    const out = await submit(values)
    if (out.ok || out.confirming) {
      setConfirmOpen(false)
      setStage('result')
      if (out.ok) {
        rememberBankCode(bank.code)
        setRecentCodes(readRecentBankCodes())
      }
    } else if (out.error?.code === 'quote_expired') {
      await requestQuote({ notice: 'That quote expired. The amounts below are updated, so please review and confirm again.' })
    }
  }, [account, bank, narration, quote, requestQuote, resolve.account, submit])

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
  const created = normalizeBankTransfer(snapshot.current, result)
  const reference = created?.reference || ''
  const needsPolling = stage === 'result' && Boolean(reference) && !isTerminalStatus(created?.status)
  const polling = useTransactionPolling(reference, { enabled: needsPolling })
  const tx = normalizeBankTransfer(snapshot.current, result, polling.transaction) // polled data wins; status is only the backend's
  const txStatus = tx?.status || ''
  const settled = useRef('')
  useEffect(() => {
    if (stage === 'result' && isTerminalStatus(txStatus) && settled.current !== reference) {
      settled.current = reference
      invalidate()
    }
  }, [stage, txStatus, reference, invalidate])

  // Offer to save the account once the transfer is accepted. Best effort: it can never affect the transfer itself.
  const saved = useRef('')
  const { supported, isSuccess: benesLoaded, items: savedItems, save } = beneficiaries
  const alreadySaved = savedItems.some((b) => b.bankCode === bank?.code && b.accountNumber === account)
  useEffect(() => {
    if (stage !== 'result' || !reference || !saveAccount || !supported || alreadySaved || saved.current === reference || !snapshot.current || !bank) return
    if (!['processing', 'successful', 'initiated', 'pending_authorization'].includes(txStatus)) return
    saved.current = reference
    save
      .mutateAsync({ bank_code: bank.code, bank_name: bank.name, account_number: snapshot.current.accountNumber, account_name: snapshot.current.accountName })
      .then(() => toast.success('Account saved for next time'))
      .catch(() => toast.error("Your transfer is fine, but we couldn't save this account."))
  }, [alreadySaved, bank, reference, save, saveAccount, stage, supported, toast, txStatus])

  // The backend can ask for a PIN/OTP: open the prompt once per transfer; the user can reopen it from the result screen.
  const askedFor = useRef('')
  useEffect(() => {
    if (stage === 'result' && txStatus === 'pending_authorization' && reference && askedFor.current !== reference) {
      askedFor.current = reference
      setStepUpOpen(true)
    }
  }, [stage, txStatus, reference])

  // Still not finished after a while: say the money is protected and offer "Report a problem". Never changes the status.
  const waiting = stage === 'result' && Boolean(reference) && !isTerminalStatus(txStatus)
  useEffect(() => {
    setLongWait(false)
    if (!waiting) return undefined
    const t = setTimeout(() => setLongWait(true), LONG_WAIT_MS)
    return () => clearTimeout(t)
  }, [waiting, reference])

  const phase = stage === 'result' && !result && confirming ? 'confirming' : 'result'
  const showResult = stage === 'result' && (Boolean(result) || confirming)

  function sendAgain() {
    reset() // fresh Idempotency-Key for the next intent
    setBank(null)
    setAccountText('')
    setConfirmedKey('')
    setAmountText('')
    setNarrationText('')
    setSaveAccount(false)
    setTouched(false)
    setQuote(null)
    setQuoteError(null)
    setQuoteNotice('')
    setStage('form')
    lastValues.current = null
    snapshot.current = null
    settled.current = ''
  }

  function pickBeneficiary(b) {
    const found = bankData.banks.find((x) => x.code === b.bankCode)
    setBank(found || { code: b.bankCode, name: b.bankName || 'Bank' })
    setAccountText(b.accountNumber)
    setConfirmedKey('') // the name is checked again and must be confirmed again
  }

  const submitErrorShown = submitStatus === 'error' && submitError?.code !== 'quote_expired' ? submitError : null
  const accountError = accountText && account.length > 0 && account.length < 10 ? 'Account numbers have 10 digits.' : undefined

  return (
    <SendShell
      subtitle="Send money to any Nigerian bank account. Every fee is shown before you confirm, and failed transfers are refunded automatically."
      frozen={frozen}
      side={<BeneficiariesCard data={beneficiaries} onPick={pickBeneficiary} disabled={showResult || frozen} />}
      extra={
        <>
          <BankQuoteModal
            open={confirmOpen && stage === 'form'}
            quote={quote}
            bank={bank}
            account={resolve.account}
            accountNumber={account}
            balanceKobo={wallet?.balanceKobo ?? null}
            narration={narration}
            notice={quoteNotice}
            error={submitErrorShown}
            busy={isBusy}
            requoting={quoting}
            onConfirm={confirmSend}
            onCancel={() => { if (!isBusy) { setConfirmOpen(false); reset() } }}
            onRefresh={() => requestQuote()}
          />
        </>
      }
    >
      <Card className="sm:!p-7" aria-live="polite">
        {showResult ? (
          <>
            <BankResultView
              phase={phase}
              tx={tx}
              polling={polling}
              longWait={longWait}
              onCheckAgain={() => lastValues.current && submit(lastValues.current)}
              onAuthorize={() => setStepUpOpen(true)}
              onSendAgain={sendAgain}
              onRestartPolling={polling.restart}
            />
            <StepUpModal open={stepUpOpen} reference={reference} onClose={() => setStepUpOpen(false)} onAuthorized={() => { setStepUpOpen(false); polling.restart() }} />
          </>
        ) : (
          <form noValidate className="space-y-7" onSubmit={(e) => { e.preventDefault(); if (canContinue) requestQuote() }}>
            <div className="space-y-4">
              <Step n={1}>Choose how to send</Step>
              <MethodPicker method="bank" onChange={onMethod} />
            </div>

            <div className="space-y-4">
              <Step n={2}>Which account?</Step>
              <BankPicker
                banks={bankData.banks}
                isLoading={bankData.isLoading}
                isError={bankData.isError}
                error={bankData.error}
                onRetry={() => bankData.refetch()}
                retrying={bankData.isFetching}
                recentCodes={recentCodes}
                value={bank?.code || ''}
                onChange={(b) => { setBank(b); setConfirmedKey('') }}
                disabled={frozen}
              />
              <RouteNotice health={health} />
              <Field label="Account number" hint="10-digit account number" error={accountError}>
                {(p) => (
                  <div className={`field ${accountError ? '!border-red-400' : ''}`}>
                    <Hash className="h-5 w-5 shrink-0 text-royal" aria-hidden="true" />
                    <input {...p} value={account} onChange={(e) => { setAccountText(digitsOnly(e.target.value)); setConfirmedKey('') }} inputMode="numeric" autoComplete="off" maxLength={10} placeholder="0123456789" disabled={frozen || !bank} />
                  </div>
                )}
              </Field>
              {!bank && <p className="-mt-2 text-xs text-ink-500">Select a bank first.</p>}
              <AccountStatus resolve={resolve} confirmed={nameConfirmed} onConfirmedChange={(on) => setConfirmedKey(on ? currentKey : '')} />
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
                <Field label={<>Narration <span className="font-medium text-ink-500">(optional)</span></>}>
                  {(p) => (
                    <div className="field">
                      <MessageSquare className="h-5 w-5 shrink-0 text-royal" aria-hidden="true" />
                      <input {...p} maxLength={NOTE_MAX} value={narrationText} onChange={(e) => setNarrationText(e.target.value)} placeholder="e.g. Rent for March" disabled={frozen} />
                    </div>
                  )}
                </Field>
              </div>
              {supported && benesLoaded && !alreadySaved && (
                <label htmlFor={saveId} className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
                  <input id={saveId} type="checkbox" className="h-4 w-4 accent-brand-600" checked={saveAccount} onChange={(e) => setSaveAccount(e.target.checked)} disabled={frozen} />
                  Save this account for next time
                </label>
              )}
            </div>

            {quoteError && <ErrorWithAction error={quoteError} />}
            <Button type="submit" className="w-full !rounded-xl !py-4 text-base" disabled={!canContinue} loading={quoting} loadingText="Getting your quote…">
              Review transfer <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Button>
            {!frozen && !canContinue && (
              <p className="-mt-3 text-center text-xs text-ink-500">
                {resolve.state === 'found' && !nameConfirmed ? 'Confirm the account name to continue.' : blocked ? 'Transfers to this bank are unavailable right now.' : 'Choose a bank, enter the account number and amount to continue.'}
              </p>
            )}
          </form>
        )}
      </Card>
    </SendShell>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CircleAlert, ChevronDown, Gauge, Loader2, ShieldCheck, Wallet } from 'lucide-react'
import { Button, ErrorState, Field, MoneyInput, Skeleton, useToast } from '../../components/ui/index.js'
import { useIdempotentSubmit } from '../../hooks/useIdempotentSubmit.js'
import { useInvalidateAfterMoneyAction } from '../../hooks/useInvalidateAfterMoneyAction.js'
import { useTransactionPolling } from '../../hooks/useTransactionPolling.js'
import { payBill } from '../../lib/api/bills.js'
import { MONEY_ERROR_MESSAGES, formatNaira, parseNairaToKobo } from '../../lib/money.js'
import { isTerminalStatus } from '../../lib/statuses.js'
import { ErrorWithAction } from '../send/SendBlocks.jsx'
import { amountIssue } from '../send/adapters.js'
import { BillConfirmModal, BillResultView, BouquetPicker, ProviderDownNotice, RenewSummary, SavedBeneficiaries, SubscriptionToggle, ValidatedCustomer } from './BillBlocks.jsx'
import {
  MIN_METER_LENGTH,
  VARIANT_LABELS,
  awaitingToken,
  billAmountIssue,
  boundsFor,
  buildBeneficiaryBody,
  buildPayBody,
  cleanMeter,
  currentBouquetOf,
  iconForKind,
  isProviderDown,
  isRetryableLookup,
  kindMeta,
  normalizeBillPayment,
  validationMessage,
} from './adapters.js'
import { useBillBeneficiaries, useBillProviders, useBillQuote, useBillValidation } from './useBillsData.js'

const AUTO_CHECK_MS = 5000
const AUTO_CHECK_MAX = 8
const TOKEN_CHECK_MS = 3000
const TOKEN_CHECK_MAX = 12

const inputShell = 'flex items-center gap-3 rounded-xl border bg-white px-4 py-3.5 transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15'
const segCls = (on) => `flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-glow' : 'bg-slate-50 text-ink-700 ring-1 ring-slate-200 hover:bg-slate-100'}`

/**
 * The shared bill flow, used by every category: choose provider -> validate the customer -> amount -> quote ->
 * confirm dialog -> idempotent pay -> polling -> receipt. Nothing is "successful" until the backend says so, and a
 * validated customer can never be edited without validating again (the fields lock; "Change meter" starts over).
 * Electricity asks for a meter and an amount; cable TV asks for a smartcard and a PLAN (renew or change) whose price
 * is the backend's; every other enabled category (betting, education, Remita, water, internet) uses the generic
 * customer number + amount form. Saved numbers fill the form but are always validated again.
 */
export default function BillFlow({ category, wallet, kyc, frozen, offline }) {
  const kind = category.kind
  const meta = kindMeta(kind)
  const isCable = kind === 'cable'
  const providersQ = useBillProviders(category.slug, kind)
  const beneficiaries = useBillBeneficiaries(category.slug)
  const toast = useToast()
  const lookup = useBillValidation()
  const quoteApi = useBillQuote()
  const invalidate = useInvalidateAfterMoneyAction()

  const [providerCode, setProviderCode] = useState('')
  const [variantChoice, setVariantChoice] = useState('prepaid')
  const [meterText, setMeterText] = useState('')
  const [amountText, setAmountText] = useState('')
  const [planMode, setPlanMode] = useState('renew') // cable: renew | change
  const [bouquetCode, setBouquetCode] = useState('')
  const [autoVerify, setAutoVerify] = useState(false)
  const [validatedFp, setValidatedFp] = useState('')
  const [touched, setTouched] = useState(false)
  const [quote, setQuote] = useState(null)
  const [stepError, setStepError] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [stage, setStage] = useState('form') // form | result
  const [tokenChecks, setTokenChecks] = useState(0)
  const lastValues = useRef(null)
  const snapshot = useRef(null)
  const autoChecks = useRef(0)
  const settled = useRef('')

  // ---------- derived form state ----------
  const providers = providersQ.providers
  const provider = providers.find((p) => p.code === providerCode && !p.down) || providers.find((p) => !p.down) || null
  const allDown = providers.length > 0 && providers.every((p) => p.down)
  const variants = provider?.variants || []
  const variant = variants.includes(variantChoice) ? variantChoice : variants[0] || ''
  const meter = cleanMeter(meterText)
  const meterOk = meter.length >= MIN_METER_LENGTH
  const fingerprint = `${provider?.code}|${variant}|${meter}`
  const isValid = lookup.state === 'valid' && validatedFp === fingerprint && Boolean(lookup.validation)
  const customer = isValid ? lookup.validation : null
  const locked = isValid || lookup.isLoading

  // Cable TV: the amount is the chosen plan's backend price, never typed. Renew is offered only when we can tell
  // which listed plan the customer is on; otherwise they choose a plan.
  const bouquets = customer?.bouquets?.length ? customer.bouquets : provider?.bouquets || []
  const currentBouquet = isCable ? currentBouquetOf(bouquets, customer?.currentPlan) : null
  const subscriptionType = isCable ? (currentBouquet ? planMode : 'change') : ''
  const bouquet = !isCable ? null : subscriptionType === 'renew' ? currentBouquet : bouquets.find((b) => b.code === bouquetCode) || null

  const bounds = boundsFor(provider, customer)
  const parsedAmount = parseNairaToKobo(amountText)
  const typedKobo = isCable ? (bouquet ? bouquet.priceKobo : null) : parsedAmount.kobo
  const bound = isValid && !isCable ? billAmountIssue(typedKobo, bounds) : null
  const balanceProblem = isValid ? amountIssue(typedKobo, wallet, kyc) : null
  const canReview = isValid && !frozen && !offline && typedKobo !== null && !bound && !balanceProblem && !quoteApi.busy
  const canVerify = Boolean(provider) && meterOk && !frozen && !offline && !lookup.isLoading

  const { submit, reset, status: submitStatus, result, error: submitError, isBusy } = useIdempotentSubmit((values, opts) => payBill(values, opts))

  // ---------- validate ----------
  const verify = useCallback(async () => {
    if (!provider || !meterOk) return
    setStepError(null)
    const v = await lookup.validate({ category, provider, variant, customerId: meter })
    if (v) setValidatedFp(fingerprint)
  }, [category, fingerprint, lookup, meter, meterOk, provider, variant])

  function changeCustomer() {
    lookup.clear()
    setValidatedFp('')
    setQuote(null)
    setStepError(null)
    setAmountText('')
    setPlanMode('renew')
    setBouquetCode('')
    setTouched(false)
  }

  // A saved number fills the form and is then validated like any typed one (no shortcut around validation).
  function pickSaved(b) {
    changeCustomer()
    if (b.providerCode) setProviderCode(b.providerCode)
    if (b.variant) setVariantChoice(b.variant)
    setMeterText(b.customerId)
    setAutoVerify(true)
  }
  useEffect(() => {
    if (autoVerify && canVerify && provider?.code === providerCode && meter) {
      setAutoVerify(false)
      verify()
    }
  }, [autoVerify, canVerify, meter, provider, providerCode, verify])

  const [saved, setSaved] = useState(false)
  const alreadySaved = beneficiaries.items.some((b) => b.customerId === meter && b.providerCode === provider?.code)
  async function saveCurrent() {
    if (!customer || !provider) return
    try {
      await beneficiaries.save.mutateAsync(buildBeneficiaryBody({ category, provider, variant, customerId: meter, validation: customer }))
      setSaved(true)
      toast.success('Saved for next time')
    } catch {
      toast.error("Couldn't save this number. Please try again.")
    }
  }

  // ---------- quote -> confirm ----------
  const quoteParams = useCallback(
    () => ({ category, provider, variant, customerId: meter, amountKobo: typedKobo, validation: customer, bouquet, subscriptionType }),
    [bouquet, category, customer, meter, provider, subscriptionType, typedKobo, variant]
  )

  async function review(e) {
    e.preventDefault()
    setTouched(true)
    if (!isValid) {
      verify()
      return
    }
    if (!canReview) return
    setStepError(null)
    const out = await quoteApi.request(quoteParams())
    if (out.error) {
      setStepError(out.error)
      return
    }
    setQuote(out.quote)
    setConfirmOpen(true)
  }

  async function refreshQuote() {
    setStepError(null)
    const out = await quoteApi.request(quoteParams())
    if (out.error) setStepError(out.error)
    else setQuote(out.quote)
  }

  const summary = useMemo(
    () =>
      customer && provider && typedKobo !== null
        ? {
            kind,
            categoryLabel: category.label,
            idLabel: meta.idLabel,
            providerName: provider.name,
            variant,
            customerId: meter,
            customerName: customer.name,
            address: customer.address,
            planName: bouquet?.name || '',
            subscriptionType,
            amountKobo: typedKobo,
          }
        : null,
    [bouquet, category.label, customer, kind, meta.idLabel, meter, provider, subscriptionType, typedKobo, variant]
  )

  // ---------- pay ----------
  const confirmPay = useCallback(async () => {
    if (!summary || !provider) return
    const values = buildPayBody({ category, provider, variant, customerId: meter, amountKobo: typedKobo, validation: customer, quote, bouquet, subscriptionType })
    lastValues.current = values
    snapshot.current = { ...summary }
    autoChecks.current = 0
    const out = await submit(values)
    if (out.ok || out.confirming) {
      setConfirmOpen(false)
      setStage('result')
    }
  }, [bouquet, category, customer, meter, provider, quote, submit, subscriptionType, summary, typedKobo, variant])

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
  const created = normalizeBillPayment(snapshot.current, result)
  const reference = created?.reference || ''
  const needsPolling = stage === 'result' && Boolean(reference) && (!isTerminalStatus(created?.status) || awaitingToken(created))
  const polling = useTransactionPolling(reference, { enabled: needsPolling })
  const tx = normalizeBillPayment(snapshot.current, result, polling.transaction) // polled data wins; status is only the backend's
  const txStatus = tx?.status || ''
  const { restart } = polling

  useEffect(() => {
    if (stage === 'result' && isTerminalStatus(txStatus) && settled.current !== reference) {
      settled.current = reference
      invalidate()
    }
  }, [stage, txStatus, reference, invalidate])

  // A prepaid payment can succeed a moment before the provider hands back the token: keep checking, then stop politely.
  const waitingForToken = stage === 'result' && awaitingToken(tx)
  useEffect(() => {
    if (!waitingForToken || tokenChecks >= TOKEN_CHECK_MAX) return undefined
    const t = setTimeout(() => {
      setTokenChecks((n) => n + 1)
      restart()
    }, TOKEN_CHECK_MS)
    return () => clearTimeout(t)
  }, [waitingForToken, tokenChecks, restart])

  const showResult = stage === 'result' && (Boolean(result) || confirming)
  const phase = stage === 'result' && !result && confirming ? 'confirming' : 'result'

  function payAnother() {
    reset() // fresh Idempotency-Key for the next intent
    lookup.clear()
    setValidatedFp('')
    setMeterText('')
    setAmountText('')
    setPlanMode('renew')
    setBouquetCode('')
    setSaved(false)
    setQuote(null)
    setStepError(null)
    setTouched(false)
    setTokenChecks(0)
    setStage('form')
    lastValues.current = null
    snapshot.current = null
    settled.current = ''
  }

  // ---------- messages ----------
  const submitErrorShown = submitStatus === 'error' ? submitError : null
  const lookupError = lookup.state === 'error' ? lookup.error : null
  const lookupDown = isProviderDown(lookupError)
  const meterError = touched && !meterOk ? `Enter a valid ${meta.noun} (at least ${MIN_METER_LENGTH} characters).` : lookupError && !lookupDown ? validationMessage(lookupError) : undefined
  const planError = isCable && isValid ? balanceProblem?.text : undefined
  const amountError = isCable ? undefined : bound
    ? bound.code === 'too_small' ? `Minimum amount is ${formatNaira(bound.min)}.` : `Maximum amount is ${formatNaira(bound.max)}.`
    : balanceProblem?.text ?? (touched && isValid && parsedAmount.error ? MONEY_ERROR_MESSAGES[parsedAmount.error] : undefined)
  const stepDown = isProviderDown(stepError)
  const submitDown = isProviderDown(submitErrorShown)

  // ---------- render ----------
  const KindIcon = iconForKind(kind)
  if (showResult) {
    return (
      <div aria-live="polite">
        <BillResultView
          phase={phase}
          tx={tx}
          polling={polling}
          tokenWaiting={waitingForToken && tokenChecks < TOKEN_CHECK_MAX}
          tokenGaveUp={waitingForToken && tokenChecks >= TOKEN_CHECK_MAX}
          onCheckAgain={() => lastValues.current && submit(lastValues.current)}
          onAgain={payAnother}
          onRestartPolling={restart}
        />
      </div>
    )
  }

  if (providersQ.isLoading) {
    return (
      <div className="mt-5 space-y-5" role="status" aria-label="Loading providers">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <span className="sr-only">Loading…</span>
      </div>
    )
  }
  if (providersQ.isError) {
    return <ErrorState error={providersQ.error} title={`Couldn't load ${category.label.toLowerCase()} providers`} onRetry={() => providersQ.refetch()} retrying={providersQ.isFetching} />
  }
  if (providers.length === 0) {
    return <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-100">{category.label} payments aren't available right now. Please try again later.</p>
  }

  return (
    <>
      <form onSubmit={review} noValidate className="mt-5 space-y-5">
        {allDown && <ProviderDownNotice onRetry={() => providersQ.refetch()} retrying={providersQ.isFetching} />}

        <SavedBeneficiaries data={beneficiaries} providers={providers} kind={kind} onPick={pickSaved} disabled={isBusy || lookup.isLoading || quoteApi.busy || frozen} />

        <Field label="Service provider">
          {(p) => (
            <div className={`${inputShell} relative border-slate-200`}>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-500"><KindIcon className="h-4 w-4" aria-hidden="true" /></span>
              <select
                {...p}
                value={provider?.code || ''}
                onChange={(e) => setProviderCode(e.target.value)}
                disabled={locked || frozen}
                className="w-full cursor-pointer appearance-none bg-transparent pr-8 text-sm font-bold outline-none disabled:cursor-not-allowed"
              >
                {providers.map((pr) => <option key={pr.code} value={pr.code} disabled={pr.down}>{pr.down ? `${pr.name} (unavailable)` : pr.name}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-4 h-5 w-5 text-ink-700" aria-hidden="true" />
            </div>
          )}
        </Field>

        {kind === 'electricity' && variants.length > 1 && (
          <div>
            <p id="meter-type-label" className="mb-2 text-sm font-bold text-ink-700">Meter type</p>
            <div role="group" aria-labelledby="meter-type-label" className="grid grid-cols-2 gap-2.5">
              {variants.map((v) => (
                <button key={v} type="button" aria-pressed={variant === v} disabled={locked || frozen} onClick={() => setVariantChoice(v)} className={segCls(variant === v)}>
                  {VARIANT_LABELS[v] || v}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <Field label={meta.idLabel} error={meterError}>
            {(p) => (
              <div className="flex items-stretch gap-2">
                <div className={`${inputShell} min-w-0 flex-1 ${meterError ? 'border-red-300' : 'border-slate-200'} ${locked ? 'bg-slate-50' : ''}`}>
                  <Gauge className="h-5 w-5 shrink-0 text-royal" aria-hidden="true" />
                  <input
                    {...p}
                    value={meterText}
                    onChange={(e) => setMeterText(cleanMeter(e.target.value))}
                    onBlur={() => setTouched(true)}
                    readOnly={locked}
                    disabled={frozen}
                    autoComplete="off"
                    inputMode="text"
                    maxLength={20}
                    placeholder={meta.placeholder}
                    className="w-full bg-transparent text-sm font-semibold outline-none placeholder:font-normal placeholder:text-ink-400/70"
                  />
                </div>
              </div>
            )}
          </Field>
          {lookupError && !lookupDown && isRetryableLookup(lookupError) && (
            <Button variant="ghost" onClick={verify} disabled={!canVerify} className="mt-1 !px-2 !py-1 text-xs">Retry</Button>
          )}
        </div>

        {lookupDown && <ProviderDownNotice name={provider?.name} onRetry={verify} retrying={lookup.isLoading} />}
        {lookup.isLoading && (
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-ink-700"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Checking this number with {provider?.name}…</p>
        )}
        {isValid && (
          <ValidatedCustomer
            validation={customer}
            onChange={changeCustomer}
            changeLabel={meta.change}
            disabled={isBusy || quoteApi.busy}
            onSave={beneficiaries.supported && !beneficiaries.isError && !beneficiaries.isLoading ? saveCurrent : undefined}
            saving={beneficiaries.save.isPending}
            saved={saved || alreadySaved}
          />
        )}

        {isCable ? (
          isValid ? (
            <>
              <SubscriptionToggle mode={subscriptionType} canRenew={Boolean(currentBouquet)} onChange={setPlanMode} disabled={isBusy || quoteApi.busy || frozen} />
              {subscriptionType === 'renew' && currentBouquet ? (
                <RenewSummary bouquet={currentBouquet} />
              ) : bouquets.length === 0 ? (
                <div role="status" data-testid="no-bouquets" className="flex flex-col gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-100 sm:flex-row sm:items-center">
                  <p className="min-w-0 flex-1 font-semibold">No plans are available for this provider right now.</p>
                  <Button variant="outline" onClick={() => providersQ.refetch()} loading={providersQ.isFetching} className="!px-3 !py-1.5 text-xs">Retry</Button>
                </div>
              ) : (
                <BouquetPicker bouquets={bouquets} value={bouquetCode} currentCode={currentBouquet?.code} onChange={setBouquetCode} disabled={frozen} error={planError} />
              )}
              {planError && subscriptionType === 'renew' && <p role="alert" className="text-xs font-semibold text-red-600">{planError}</p>}
              {balanceProblem && (
                <Link to={balanceProblem.code === 'insufficient_funds' ? '/dashboard/virtual' : '/dashboard/kyc'} className="inline-block text-xs font-bold text-royal underline">
                  {balanceProblem.code === 'insufficient_funds' ? 'Fund wallet' : 'Upgrade your tier'}
                </Link>
              )}
            </>
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-ink-500 ring-1 ring-slate-100">Verify the {meta.noun} to see the plans.</p>
          )
        ) : (
        <div>
          <MoneyInput
            label="Amount"
            value={amountText}
            onChange={(text) => setAmountText(text)}
            onBlur={() => setTouched(true)}
            error={amountError}
            disabled={!isValid || frozen}
            hint={!isValid ? `Verify the ${meta.noun} first.` : bounds.minKobo != null ? `Minimum ${formatNaira(bounds.minKobo)}${wallet?.balanceKobo != null ? ` • Available: ${formatNaira(wallet.balanceKobo)}` : ''}` : wallet?.balanceKobo != null ? `Available: ${formatNaira(wallet.balanceKobo)}` : undefined}
          />
          {balanceProblem && !bound && (
            <Link to={balanceProblem.code === 'insufficient_funds' ? '/dashboard/virtual' : '/dashboard/kyc'} className="mt-1.5 inline-block text-xs font-bold text-royal underline">
              {balanceProblem.code === 'insufficient_funds' ? 'Fund wallet' : 'Upgrade your tier'}
            </Link>
          )}
        </div>

        )}

        <p className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-4 py-3 text-sm text-ink-700 ring-1 ring-slate-100">
          <Wallet className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /> Paid from your NairaFlow wallet.
          <ShieldCheck className="ml-auto hidden h-4 w-4 shrink-0 text-brand-600 sm:block" aria-hidden="true" />
        </p>

        {offline && <p role="status" className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"><CircleAlert className="h-4 w-4" aria-hidden="true" /> You're offline. Reconnect to pay bills.</p>}
        {stepError && !confirmOpen && (stepDown ? <ProviderDownNotice name={provider?.name} onRetry={refreshQuote} retrying={quoteApi.busy} /> : <ErrorWithAction error={stepError} />)}
        {submitErrorShown && !confirmOpen && (submitDown ? <ProviderDownNotice name={provider?.name} /> : <ErrorWithAction error={submitErrorShown} />)}

        <Button
          type="submit"
          disabled={frozen || offline || (isValid && isCable && !bouquet)}
          loading={lookup.isLoading || quoteApi.busy}
          loadingText={lookup.isLoading ? 'Checking…' : 'Getting your quote…'}
          className="w-full !rounded-xl !py-4 text-base"
        >
          {isValid ? 'Review payment' : meta.verify} <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Button>
      </form>

      <BillConfirmModal
        open={confirmOpen && stage === 'form'}
        summary={summary}
        quote={quote}
        balanceKobo={wallet?.balanceKobo ?? null}
        error={submitErrorShown || stepError}
        busy={isBusy}
        requoting={quoteApi.busy}
        onConfirm={confirmPay}
        onRefresh={refreshQuote}
        onCancel={() => {
          if (isBusy) return
          setConfirmOpen(false)
          setStepError(null)
          reset()
        }}
      />
    </>
  )
}

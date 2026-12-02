import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CircleAlert, Globe, Smartphone, Tv, UserRound, Zap } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, ErrorState, Field, MoneyInput } from '../components/ui/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useIdempotentSubmit } from '../hooks/useIdempotentSubmit.js'
import { useInvalidateAfterMoneyAction } from '../hooks/useInvalidateAfterMoneyAction.js'
import { useWritesDisabled } from '../hooks/useOnlineStatus.js'
import { useTransactionPolling } from '../hooks/useTransactionPolling.js'
import { purchaseAirtime } from '../lib/api/bills.js'
import { formatNaira, parseNairaToKobo } from '../lib/money.js'
import { normalizeNgPhone } from '../lib/phone.js'
import { isTerminalStatus } from '../lib/statuses.js'
import { FrozenBanner } from '../features/dashboard/DashboardBlocks.jsx'
import { useKycBlock, useWalletBlock } from '../features/dashboard/useDashboardData.js'
import { ErrorWithAction } from '../features/send/SendBlocks.jsx'
import { Step } from '../features/send/SendLayout.jsx'
import { amountIssue } from '../features/send/adapters.js'
import { NetworkMark, NetworkPicker, NetworkPickerSkeleton, PlansCard, PurchaseConfirmModal, PurchaseResultView, RecentCard } from '../features/airtime/AirtimeBlocks.jsx'
import { airtimeBoundsIssue, buildPurchaseBody, detectNetwork, normalizePurchase, phoneDigits, presetsFor, toLocalPhone } from '../features/airtime/adapters.js'
import { useAirtimeCatalog, useRecentPurchases } from '../features/airtime/useAirtimeData.js'

const AUTO_CHECK_MS = 5000
const AUTO_CHECK_MAX = 8

const tabCls = (on) => `flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold transition ${on ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-glow' : 'bg-slate-50 text-ink-700 ring-1 ring-slate-200 hover:bg-slate-100'}`
const inputShell = 'flex items-center gap-3 rounded-xl border bg-white px-4 py-3.5 transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15'

/** Airtime and data. Catalog-driven; confirm -> idempotent purchase -> polling -> receipt. Nothing is "successful" until the backend says so. */
export default function BuyAirtime() {
  const formRef = useRef(null)
  const { user } = useAuth()
  const { wallet } = useWalletBlock()
  const { kyc } = useKycBlock()
  const catalogQ = useAirtimeCatalog()
  const recentQ = useRecentPurchases()
  const invalidate = useInvalidateAfterMoneyAction()
  const offline = useWritesDisabled()
  const frozen = Boolean(wallet?.frozen)

  const [kind, setKind] = useState('airtime') // airtime | data
  const [networkChoice, setNetworkChoice] = useState('')
  const [phoneText, setPhoneText] = useState('')
  const [amountText, setAmountText] = useState('')
  const [planCode, setPlanCode] = useState('')
  const [touched, setTouched] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [stage, setStage] = useState('form') // form | result
  const lastValues = useRef(null)
  const snapshot = useRef(null)
  const autoChecks = useRef(0)
  const settled = useRef('')

  const { networks } = catalogQ.catalog
  const network = networks.find((n) => n.id === networkChoice) || networks[0] || null
  const plans = network?.plans || []
  const plan = kind === 'data' ? plans.find((p) => p.code === planCode) || null : null

  const e164 = normalizeNgPhone(phoneText)
  const phoneOk = e164 !== null
  const suggestion = phoneOk ? detectNetwork(phoneText) : null
  const suggested = suggestion && suggestion !== network?.id ? networks.find((n) => n.id === suggestion) : null
  const myPhone = toLocalPhone(user?.phone)

  const typedKobo = parseNairaToKobo(amountText).kobo
  const amountKobo = kind === 'data' ? plan?.priceKobo ?? null : typedKobo
  const bounds = kind === 'airtime' ? airtimeBoundsIssue(typedKobo, network) : null
  const balanceProblem = amountIssue(amountKobo, wallet, kyc)
  const presets = presetsFor(network)
  const canReview = !frozen && !offline && Boolean(network) && phoneOk && amountKobo !== null && !bounds && !balanceProblem

  const { submit, reset, status: submitStatus, result, error: submitError, isBusy } = useIdempotentSubmit((values, opts) => purchaseAirtime(values, opts))

  // ---------- choices ----------
  function switchKind(next) {
    setKind(next)
    setAmountText('')
    setPlanCode('')
    setTouched(false)
  }
  function chooseNetwork(id) {
    setNetworkChoice(id)
    setPlanCode('') // plans belong to a network
  }
  function pickPlan(p) {
    setKind('data')
    setPlanCode(p.code)
    setAmountText('')
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // ---------- submit ----------
  const summary = useMemo(
    () =>
      network && phoneOk && amountKobo !== null
        ? { kind, networkName: network.name, phone: toLocalPhone(phoneText), amountKobo, planLabel: plan?.label || '', validity: plan?.validity || '' }
        : null,
    [amountKobo, kind, network, phoneOk, phoneText, plan]
  )

  function review(e) {
    e.preventDefault()
    setTouched(true)
    if (canReview) setConfirmOpen(true)
  }

  const confirmPay = useCallback(async () => {
    if (!network || !phoneOk || amountKobo === null) return
    const values = buildPurchaseBody({ kind, network, phone: phoneText, amountKobo, plan })
    lastValues.current = values
    snapshot.current = { kind, networkName: network.name, phone: toLocalPhone(phoneText), planLabel: plan?.label || '', amountKobo }
    autoChecks.current = 0
    const out = await submit(values)
    if (out.ok || out.confirming) {
      setConfirmOpen(false)
      setStage('result')
    }
  }, [amountKobo, kind, network, phoneOk, phoneText, plan, submit])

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
  const created = normalizePurchase(snapshot.current, result)
  const reference = created?.reference || ''
  const needsPolling = stage === 'result' && Boolean(reference) && !isTerminalStatus(created?.status)
  const polling = useTransactionPolling(reference, { enabled: needsPolling })
  const tx = normalizePurchase(snapshot.current, result, polling.transaction) // polled data wins; status is only the backend's
  const txStatus = tx?.status || ''
  useEffect(() => {
    if (stage === 'result' && isTerminalStatus(txStatus) && settled.current !== reference) {
      settled.current = reference
      invalidate()
    }
  }, [stage, txStatus, reference, invalidate])

  const showResult = stage === 'result' && (Boolean(result) || confirming)
  const phase = stage === 'result' && !result && confirming ? 'confirming' : 'result'

  function buyAgain() {
    reset() // fresh Idempotency-Key for the next intent
    setPhoneText('')
    setAmountText('')
    setPlanCode('')
    setTouched(false)
    setStage('form')
    lastValues.current = null
    snapshot.current = null
    settled.current = ''
  }

  const submitErrorShown = submitStatus === 'error' ? submitError : null
  const phoneError = touched && !phoneOk ? 'Enter a valid Nigerian phone number, e.g. 08012345678.' : undefined
  const amountError = bounds
    ? bounds.code === 'too_small' ? `Minimum amount is ${formatNaira(bounds.min)}.` : `Maximum amount is ${formatNaira(bounds.max)}.`
    : balanceProblem && kind === 'airtime' ? balanceProblem.text : undefined

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[1280px] space-y-6">
        <HeaderWash />
        <PageHeader icon={Smartphone} title="Buy Airtime & Data" subtitle="Top up your phone and get data instantly. Failed purchases are refunded automatically.">
          <div className="relative flex min-h-[110px] items-center overflow-hidden rounded-3xl bg-gradient-to-r from-brand-50 to-brand-200/80 px-5 py-4 ring-1 ring-brand-100 sm:min-w-[400px]">
            <Zap className="h-9 w-9 shrink-0 fill-brand-500 text-brand-500" aria-hidden="true" />
            <div className="ml-4 max-w-[55%] leading-tight sm:max-w-[48%]">
              <p className="font-extrabold">Instant Top-up</p>
              <p className="mt-0.5 text-sm text-ink-700">Enjoy fast and reliable service.</p>
            </div>
            <img src="/img/woman.webp" alt="" className="pointer-events-none absolute bottom-0 right-2 h-[115%] w-auto select-none object-contain object-bottom" loading="lazy" />
          </div>
        </PageHeader>
        {frozen && <FrozenBanner />}

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,.9fr)]">
          <Card className="sm:!p-7" aria-live="polite">
            {showResult ? (
              <PurchaseResultView
                phase={phase}
                tx={tx}
                polling={polling}
                onCheckAgain={() => lastValues.current && submit(lastValues.current)}
                onAgain={buyAgain}
                onRestartPolling={polling.restart}
              />
            ) : (
              <form ref={formRef} onSubmit={review} noValidate className="scroll-mt-24 space-y-7">
                <div className="space-y-4">
                  <Step n={1}>Select service</Step>
                  <div role="group" aria-label="Service" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <button type="button" aria-pressed={kind === 'airtime'} onClick={() => switchKind('airtime')} className={tabCls(kind === 'airtime')}>
                      <Smartphone className={`h-[18px] w-[18px] ${kind === 'airtime' ? '' : 'text-royal'}`} aria-hidden="true" /> Airtime
                    </button>
                    <button type="button" aria-pressed={kind === 'data'} onClick={() => switchKind('data')} className={tabCls(kind === 'data')}>
                      <Globe className={`h-[18px] w-[18px] ${kind === 'data' ? '' : 'text-royal'}`} aria-hidden="true" /> Data
                    </button>
                    <Link to="/dashboard/bills" className={`${tabCls(false)} col-span-2 sm:col-span-1`}><Tv className="h-[18px] w-[18px] text-royal" aria-hidden="true" /> Cable TV &amp; bills</Link>
                  </div>
                </div>

                <div className="space-y-4">
                  <Step n={2}>Choose network</Step>
                  {catalogQ.isLoading ? (
                    <NetworkPickerSkeleton />
                  ) : catalogQ.isError ? (
                    <ErrorState error={catalogQ.error} title="Couldn't load networks" onRetry={() => catalogQ.refetch()} retrying={catalogQ.isFetching} className="!py-6" />
                  ) : networks.length === 0 ? (
                    <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-100">Airtime and data aren't available right now. Please try again later.</p>
                  ) : (
                    <NetworkPicker networks={networks} value={network?.id} onChange={chooseNetwork} disabled={frozen} />
                  )}
                </div>

                <div className="space-y-4">
                  <Step n={3}>Enter details</Step>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Field label="Phone number" error={phoneError} hint={phoneOk ? undefined : 'Nigerian mobile number'}>
                        {(p) => (
                          <div className={`${inputShell} ${phoneError ? 'border-red-300' : 'border-slate-200'}`}>
                            <Smartphone className="h-5 w-5 shrink-0 text-royal" aria-hidden="true" />
                            <input
                              {...p}
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel"
                              maxLength={14}
                              value={phoneText}
                              onChange={(e) => setPhoneText(phoneDigits(e.target.value))}
                              onBlur={() => setTouched(true)}
                              placeholder="e.g. 08012345678"
                              disabled={frozen}
                              className="w-full bg-transparent text-sm font-semibold outline-none placeholder:font-normal placeholder:text-ink-400/70"
                            />
                          </div>
                        )}
                      </Field>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {myPhone && (
                          <button type="button" onClick={() => setPhoneText(myPhone)} disabled={frozen} className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-royal-900 ring-1 ring-blue-100 hover:bg-blue-100">
                            <UserRound className="h-3.5 w-3.5" aria-hidden="true" /> My number
                          </button>
                        )}
                        {recentQ.numbers.map((n) => (
                          <button key={n.phone} type="button" onClick={() => { setPhoneText(n.phone); if (n.network && networks.some((x) => x.id === n.network)) chooseNetwork(n.network) }} disabled={frozen} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-ink-700 hover:bg-slate-200">
                            {n.phone}
                          </button>
                        ))}
                      </div>
                      {suggested && (
                        <p role="status" className="mt-2 text-xs text-ink-500">
                          This number looks like {suggested.name}.{' '}
                          <button type="button" onClick={() => chooseNetwork(suggested.id)} className="font-bold text-royal underline">Use {suggested.name}</button>
                        </p>
                      )}
                    </div>

                    <div>
                      {kind === 'airtime' ? (
                        <>
                          <MoneyInput
                            label="Amount"
                            value={amountText}
                            onChange={(text) => setAmountText(text)}
                            onBlur={() => setTouched(true)}
                            showErrors={touched}
                            error={amountError}
                            disabled={frozen}
                            hint={wallet?.balanceKobo != null ? `Available: ${formatNaira(wallet.balanceKobo)}` : undefined}
                          />
                          {balanceProblem && !bounds && (
                            <Link to={balanceProblem.code === 'insufficient_funds' ? '/dashboard/virtual' : '/dashboard/kyc'} className="mt-1.5 inline-block text-xs font-bold text-royal underline">
                              {balanceProblem.code === 'insufficient_funds' ? 'Fund wallet' : 'Upgrade your tier'}
                            </Link>
                          )}
                        </>
                      ) : (
                        <Field label="Data plan" error={touched && !plan ? 'Choose a data plan from the list.' : balanceProblem ? balanceProblem.text : undefined}>
                          {(p) => (
                            <div className={`${inputShell} bg-slate-50 ${(touched && !plan) || balanceProblem ? 'border-red-300' : 'border-slate-200'}`}>
                              <Globe className="h-5 w-5 shrink-0 text-royal" aria-hidden="true" />
                              <input {...p} readOnly value={plan ? `${plan.label} • ${formatNaira(plan.priceKobo)}` : ''} placeholder="Pick a plan" className="w-full bg-transparent text-sm font-semibold outline-none placeholder:font-normal placeholder:text-ink-400/70" />
                            </div>
                          )}
                        </Field>
                      )}
                    </div>
                  </div>

                  {kind === 'airtime' && presets.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-2" role="group" aria-label="Quick amounts">
                      {presets.map((k) => (
                        <button key={k} type="button" disabled={frozen} aria-pressed={typedKobo === k} onClick={() => setAmountText(formatNaira(k).slice(1))} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${typedKobo === k ? 'bg-brand-600 text-white' : 'bg-blue-50 text-royal-900 ring-1 ring-blue-100 hover:bg-blue-100'}`}>
                          {formatNaira(k).replace(/\.00$/, '')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {offline && <p role="status" className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"><CircleAlert className="h-4 w-4" aria-hidden="true" /> You're offline. Reconnect to buy airtime or data.</p>}
                {submitErrorShown && !confirmOpen && <ErrorWithAction error={submitErrorShown} />}

                <Button type="submit" disabled={touched ? !canReview : false} className="w-full !rounded-xl !py-4 text-base">
                  Review purchase <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </Button>
              </form>
            )}
          </Card>

          <div className="grid min-w-0 grid-cols-1 gap-6">
            <PlansCard catalog={catalogQ} network={network} plans={plans} selectedCode={plan?.code} onSelect={pickPlan} disabled={frozen} />
            <RecentCard data={recentQ} />
          </div>
        </div>

        <section className="relative isolate flex flex-col gap-5 overflow-hidden rounded-3xl bg-gradient-to-r from-sky-600 via-brand-600 to-brand-500 p-6 text-white shadow-soft sm:flex-row sm:items-center sm:p-7">
          <span className="hidden h-24 w-14 shrink-0 rotate-[-8deg] place-items-center rounded-2xl border-4 border-royal-900 bg-white text-brand-600 shadow-lg sm:grid" aria-hidden="true"><Zap className="h-7 w-7 fill-brand-500" /></span>
          <div className="flex-1">
            <h2 className="text-2xl font-extrabold leading-tight sm:text-3xl">Stay Connected Always</h2>
            <p className="mt-1 text-white/90">Top up airtime and data anytime, anywhere.</p>
          </div>
          {networks.length > 0 && (
            <div className="hidden items-center gap-5 rounded-2xl bg-white/90 px-6 py-3 lg:flex" aria-hidden="true">
              {networks.map(({ id, name, logoUrl }) => <NetworkMark key={id} id={id} name={name} logoUrl={logoUrl} className="scale-90" />)}
            </div>
          )}
        </section>
      </div>

      <PurchaseConfirmModal
        open={confirmOpen && stage === 'form'}
        summary={summary}
        balanceKobo={wallet?.balanceKobo ?? null}
        error={submitErrorShown}
        busy={isBusy}
        onConfirm={confirmPay}
        onCancel={() => { if (!isBusy) { setConfirmOpen(false); reset() } }}
      />
    </DashboardLayout>
  )
}

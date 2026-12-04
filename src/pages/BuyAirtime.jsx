import { useRef, useState } from 'react'
import { Check, CircleDollarSign, Smartphone, Wifi, Zap } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, Field, Input } from '../components/ui/index.js'
import { createMockIntentKey, useMockFinance } from '../context/MockFinanceContext.jsx'
import { formatNaira, parseNairaToKobo, MONEY_ERROR_MESSAGES } from '../lib/money.js'
import Modal from '../components/ui/Modal.jsx'
import PinModal from '../components/finance/PinModal.jsx'
import ReceiptModal from '../components/finance/ReceiptModal.jsx'
import MockFlowChrome from '../components/finance/MockFlowChrome.jsx'
import MockOutcomeControl from '../components/finance/MockOutcomeControl.jsx'

const networks = ['MTN', 'Airtel', 'Glo', '9mobile']
const plansByNetwork = {
  MTN: [{ label: '1GB - 1 Day', price: 500, validity: '1 day' }, { label: '2GB - 2 Days', price: 1000, validity: '2 days' }, { label: '6GB - 7 Days', price: 2500, validity: '7 days' }, { label: '15GB - 30 Days', price: 5000, validity: '30 days' }],
  Airtel: [{ label: '1.5GB - 1 Day', price: 600, validity: '1 day' }, { label: '3GB - 7 Days', price: 1500, validity: '7 days' }, { label: '10GB - 30 Days', price: 4000, validity: '30 days' }],
  Glo: [{ label: '1.5GB - 1 Day', price: 500, validity: '1 day' }, { label: '4.5GB - 7 Days', price: 2000, validity: '7 days' }, { label: '12GB - 30 Days', price: 4500, validity: '30 days' }],
  '9mobile': [{ label: '1GB - 1 Day', price: 300, validity: '1 day' }, { label: '4GB - 7 Days', price: 1500, validity: '7 days' }, { label: '11GB - 30 Days', price: 4000, validity: '30 days' }],
}

export default function BuyAirtime() {
  const { state, debitTransaction, createTransaction } = useMockFinance()
  const [kind, setKind] = useState('airtime')
  const [network, setNetwork] = useState('MTN')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [planIndex, setPlanIndex] = useState(0)
  const [pinOpen, setPinOpen] = useState(false)
  const [review, setReview] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [result, setResult] = useState(null)
  const [outcome, setOutcome] = useState('successful')
  const [error, setError] = useState('')
  const processingRef = useRef(false)
  const intentKeyRef = useRef(createMockIntentKey())
  const plans = plansByNetwork[network]
  const parsed = parseNairaToKobo(amount)
  const purchaseKobo = kind === 'airtime' ? (parsed.kobo || 0) : (plans[planIndex]?.price || 0) * 100
  const phoneValid = /^0\d{10}$/.test(phone)
  const balanceError = purchaseKobo > state.balanceKobo ? 'Insufficient available balance.' : ''
  const amountError = kind === 'airtime' && amount
    ? parsed.error ? MONEY_ERROR_MESSAGES[parsed.error] : parsed.kobo < 10000 ? 'Minimum airtime amount is ₦100.' : balanceError
    : balanceError
  const currentStep = result || receipt ? 3 : review || pinOpen || processing ? 2 : 1

  function openReview() {
    intentKeyRef.current = createMockIntentKey()
    setReview(true)
  }

  async function complete() {
    if (processingRef.current) return
    processingRef.current = true
    setPinOpen(false)
    setProcessing(true)
    await new Promise((resolve) => setTimeout(resolve, 800))
    try {
      const plan = kind === 'data' ? plans[planIndex] : null
      const details = { type: kind, amount: purchaseKobo, fee: 0, totalDebit: purchaseKobo, recipient: phone, description: `${network} ${kind}${plan ? ` • ${plan.label}` : ''}`, network, idempotencyKey: intentKeyRef.current }
      const tx = outcome === 'successful'
        ? debitTransaction(details)
        : createTransaction({ ...details, status: 'failed', failureMessage: `The mock ${kind} provider declined the purchase.` })
      setReceipt(tx)
      setResult({ ok: tx.status === 'successful', message: tx.status === 'successful' ? `${kind === 'airtime' ? 'Airtime' : 'Data'} purchase completed successfully.` : `The mock ${kind} purchase failed. Your wallet was not debited.` })
    } catch (e) {
      if (e.transaction) setReceipt(e.transaction)
      setError(e.message)
      setResult({ ok: false, message: e.message })
    } finally {
      setProcessing(false)
      processingRef.current = false
      intentKeyRef.current = createMockIntentKey()
    }
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1100px] space-y-6">
        <HeaderWash /><PageHeader icon={Smartphone} title="Airtime & Data" subtitle="Top up a phone or choose a data plan." />
        <MockFlowChrome current={currentStep} steps={['Choose service', 'Review', 'Confirm']} />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
          <Card className="!p-5 sm:!p-7">
            <div className="mb-6 flex items-start justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-[.14em] text-brand-700">Mobile top-up</p><h2 className="mt-1 text-xl font-black text-royal-900">What do you need today?</h2></div><span className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-50 text-amber-600">{kind === 'airtime' ? <Smartphone className="h-5 w-5" /> : <Wifi className="h-5 w-5" />}</span></div>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
              <button type="button" aria-pressed={kind === 'airtime'} onClick={() => setKind('airtime')} className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition ${kind === 'airtime' ? 'bg-white text-royal-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'}`}><Smartphone className="h-4 w-4" />Airtime</button>
              <button type="button" aria-pressed={kind === 'data'} onClick={() => setKind('data')} className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition ${kind === 'data' ? 'bg-white text-royal-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'}`}><Wifi className="h-4 w-4" />Data</button>
            </div>
            <div className="mt-6">
              <p className="mb-2 text-sm font-bold text-ink-700">Select mobile network</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{networks.map((n) => <button key={n} type="button" aria-pressed={network === n} onClick={() => { setNetwork(n); setPlanIndex(0) }} className={`relative flex min-h-14 items-center justify-center rounded-xl border px-3 text-sm font-extrabold transition ${network === n ? 'border-brand-400 bg-brand-50 text-brand-800 ring-2 ring-brand-100' : 'border-slate-200 bg-white text-ink-700 hover:border-brand-200 hover:bg-slate-50'}`}>{n}{network === n && <Check className="absolute right-2 top-2 h-3.5 w-3.5 text-brand-700" />}</button>)}</div>
            </div>
            <div className="mt-5">
              <Input label="Phone number" required inputMode="tel" maxLength={11} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="080 1234 5678" hint="Enter the 11-digit Nigerian number to receive the top-up." />
              {phone && !phoneValid && <p role="alert" className="mt-2 text-xs font-semibold text-red-600">Enter a valid 11-digit Nigerian phone number.</p>}
            </div>
            {kind === 'airtime' ? (
              <div className="mt-5">
                <Input label="Airtime amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && amountError ? amountError : undefined} placeholder="Enter amount" />
                <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-ink-500">Quick amounts</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{[100,200,500,1000,2000,5000].map((v) => <button key={v} type="button" onClick={() => setAmount(String(v))} className={`rounded-xl border px-2 py-2.5 text-xs font-extrabold transition ${amount === String(v) ? 'border-brand-400 bg-brand-50 text-brand-800' : 'border-slate-200 bg-white hover:border-brand-300 hover:bg-brand-50'}`}>₦{v.toLocaleString()}</button>)}</div>
              </div>
            ) : (
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between"><p className="text-sm font-bold text-ink-700">Choose a data plan</p><span className="text-xs text-ink-500">{plans.length} plans</span></div>
                <div className="grid gap-2 sm:grid-cols-2">{plans.map((plan, i) => <button key={plan.label} type="button" aria-label={`${plan.label}, ${plan.price} naira, ${plan.validity}`} aria-pressed={planIndex === i} onClick={() => setPlanIndex(i)} className={`group flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition ${planIndex === i ? 'border-brand-400 bg-brand-50 ring-2 ring-brand-100' : 'border-slate-200 bg-white hover:border-brand-200 hover:bg-slate-50'}`}><span><strong className="block text-base text-royal-900">{plan.label.split(' - ')[0]}</strong><span className="mt-1 block text-xs text-ink-500">{plan.validity} validity</span></span><span className="text-right"><strong className="block text-sm">₦{plan.price.toLocaleString()}</strong><span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${planIndex === i ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-ink-500'}`}>{planIndex === i ? 'Selected' : 'Select'}</span></span></button>)}</div>
              </div>
            )}
            <div className="mt-5"><MockOutcomeControl value={outcome} onChange={setOutcome} /></div>
            {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          </Card>
          <div className="space-y-4 lg:sticky lg:top-28">
            <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-royal-900 via-[#183a8b] to-[#176f7b] p-6 text-white shadow-card">
              <div className="flex items-center justify-between"><span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">{network} {kind}</span><CircleDollarSign className="h-5 w-5 text-brand-300" /></div>
              <p className="mt-6 text-sm text-white/65">Purchase total</p><p className="mt-1 text-3xl font-black">{formatNaira(purchaseKobo)}</p>
              <div className="my-5 border-t border-white/15" />
              <div className="space-y-3 text-sm"><div className="flex justify-between gap-3"><span className="text-white/70">Mobile number</span><span className="font-bold">{phone || 'Not entered'}</span></div><div className="flex justify-between"><span className="text-white/70">Network</span><strong>{network}</strong></div>{kind === 'data' && <div className="flex justify-between"><span className="text-white/70">Validity</span><strong>{plans[planIndex]?.validity}</strong></div>}<div className="flex justify-between"><span className="text-white/70">Fee</span><strong>₦0.00</strong></div></div>
              <div className="mt-5 rounded-2xl bg-white/10 p-4"><div className="flex justify-between"><span className="font-bold">Available balance</span><span className="font-black">{formatNaira(state.balanceKobo)}</span></div></div>
              <Button className="mt-5 w-full !rounded-xl !bg-white !text-royal-900 !shadow-none hover:!bg-brand-50" disabled={!phoneValid || purchaseKobo <= 0 || Boolean(amountError)} onClick={openReview}>Review purchase <Zap className="h-4 w-4" /></Button>
            </section>
            <div className="rounded-2xl border border-slate-100 bg-white p-4 text-xs leading-relaxed text-ink-500 shadow-soft"><strong className="text-ink-700">Instant mock top-up:</strong> successful test purchases update your local wallet and transaction history.</div>
          </div>
        </div>
      </div>
      <Modal open={review} onClose={() => setReview(false)} title="Confirm purchase"><p className="text-sm"><strong>{network} {kind}</strong> for <strong>{phone}</strong></p><p className="mt-2 text-2xl font-black text-royal-900">{formatNaira(purchaseKobo)}</p><p className="mt-3 text-xs text-ink-500">Test outcome: <strong className="capitalize text-ink-700">{outcome}</strong></p><div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Edit details</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Enter PIN</Button></div></Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={complete} actionLabel="Confirm purchase" />
      <Modal open={processing} dismissible={false} title="Processing purchase"><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm text-ink-500">Completing your top-up…</p></div></Modal>
      <Modal open={Boolean(result)} onClose={() => setResult(null)} title={result?.ok ? 'Purchase successful' : 'Purchase failed'}><p className={result?.ok ? 'text-brand-700' : 'text-red-700'}>{result?.message}</p><Button className="mt-5 w-full" onClick={() => setResult(null)}>{receipt ? 'View receipt' : 'Close'}</Button></Modal>
      <ReceiptModal open={Boolean(receipt) && !result} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

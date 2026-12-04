import { useRef, useState } from 'react'
import { BadgeCheck, Cable, FileText, Wifi, Zap } from 'lucide-react'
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

const categories = [
  { name: 'Electricity', icon: Zap, providers: ['Ikeja Electric', 'Eko Electric', 'AEDC', 'Kaduna Electric'] },
  { name: 'Cable TV', icon: Cable, providers: ['DSTV', 'GOtv', 'Startimes'] },
  { name: 'Internet', icon: Wifi, providers: ['Spectranet', 'Smile', 'Swift'] },
]
const packages = {
  'Cable TV': [
    { name: 'Basic', description: 'Monthly starter package', amount: 350000 },
    { name: 'Family', description: 'Monthly family package', amount: 1050000 },
    { name: 'Premium', description: 'Monthly premium package', amount: 3150000 },
  ],
  Internet: [
    { name: '10GB', description: '30 days validity', amount: 500000 },
    { name: '25GB', description: '30 days validity', amount: 1000000 },
    { name: '50GB', description: '30 days validity', amount: 1800000 },
  ],
}

export default function PayBills() {
  const { state, debitTransaction, createTransaction } = useMockFinance()
  const [category, setCategory] = useState('Electricity')
  const [provider, setProvider] = useState('Ikeja Electric')
  const [customer, setCustomer] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [meterType, setMeterType] = useState('Prepaid')
  const [packageIndex, setPackageIndex] = useState(0)
  const [amount, setAmount] = useState('')
  const [outcome, setOutcome] = useState('successful')
  const [review, setReview] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  const processingRef = useRef(false)
  const intentKeyRef = useRef(createMockIntentKey())
  const plan = category === 'Electricity' ? null : packages[category][packageIndex]
  const parsed = parseNairaToKobo(amount)
  const amountKobo = plan?.amount ?? parsed.kobo
  const amountError = category !== 'Electricity'
    ? (amountKobo > state.balanceKobo ? 'Insufficient available balance.' : '')
    : parsed.error
      ? MONEY_ERROR_MESSAGES[parsed.error]
      : parsed.kobo < 10000
        ? 'Minimum bill payment is ₦100.'
        : parsed.kobo > state.balanceKobo
          ? 'Insufficient available balance.'
          : ''
  const currentStep = result || receipt ? 3 : review || pinOpen || processing ? 2 : 1

  function switchCategory(next) {
    const option = categories.find((item) => item.name === next)
    setCategory(next)
    setProvider(option.providers[0])
    setCustomer('')
    setCustomerName('')
    setAmount('')
    setPackageIndex(0)
    setError('')
  }

  function verifyCustomer() {
    setError('')
    setCustomerName('')
    if (customer.trim().length < 5) {
      setError('Enter at least 5 characters for the mock account or meter number.')
      return
    }

    setCustomerName('Demo Customer')
  }

  function openReview() {
    intentKeyRef.current = createMockIntentKey()
    setReview(true)
  }

  async function complete() {
    if (processingRef.current) return
    processingRef.current = true
    setPinOpen(false)
    setProcessing(true)
    setError('')
    await new Promise((resolve) => setTimeout(resolve, 750))
    try {
      const description = `${category} payment - ${provider}${plan ? ` (${plan.name})` : ''}`
      const details = {
        type: 'bill',
        amount: amountKobo,
        fee: 0,
        totalDebit: amountKobo,
        recipient: `${provider} • ${customer}`,
        description,
        status: outcome,
        idempotencyKey: intentKeyRef.current,
        ...(outcome === 'failed' ? { failureMessage: 'The mock bill provider declined this payment.' } : {}),
      }
      const tx = outcome === 'successful' ? debitTransaction(details) : createTransaction(details)
      setReceipt(tx)
      setResult({ ok: tx.status === 'successful', message: tx.status === 'successful' ? 'Bill payment completed successfully.' : 'The mock provider declined the payment. Your wallet was not debited.' })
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
        <HeaderWash />
        <PageHeader icon={FileText} title="Pay Bills" subtitle="Pay electricity, TV, and internet bills with local mock data." />
        <MockFlowChrome current={currentStep} steps={['Service details', 'Review', 'Confirm']} />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,.8fr)]">
          <div className="space-y-5">
            <Card className="!p-4 sm:!p-5">
              <p className="mb-3 text-xs font-extrabold uppercase tracking-[.14em] text-ink-500">Choose a service</p>
              <div className="grid grid-cols-3 gap-2">
                {categories.map(({ name, icon: Icon }) => <button key={name} type="button" aria-pressed={category === name} onClick={() => switchCategory(name)} className={`flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl border px-2 text-sm font-extrabold transition ${category === name ? 'border-brand-300 bg-brand-50 text-brand-800 ring-2 ring-brand-100' : 'border-slate-200 bg-white text-ink-600 hover:border-brand-200 hover:bg-slate-50'}`}><Icon className="h-5 w-5" />{name}</button>)}
              </div>
            </Card>
            <Card className="!p-5 sm:!p-7">
              <div className="mb-6 flex items-start justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-[.14em] text-brand-700">{category} service</p><h2 className="mt-1 text-xl font-black text-royal-900">Enter your bill details</h2></div><span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-50 text-brand-700"><FileText className="h-5 w-5" /></span></div>
              <div className="space-y-5">
                <Field label="Provider" required>{(props) => <select {...props} value={provider} onChange={(e) => { setProvider(e.target.value); setCustomerName('') }} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 font-medium outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10">{categories.find((item) => item.name === category).providers.map((item) => <option key={item}>{item}</option>)}</select>}</Field>
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                  <Input label={category === 'Electricity' ? 'Meter number' : category === 'Cable TV' ? 'Smartcard / IUC number' : 'Customer / account ID'} required inputMode={category === 'Electricity' || category === 'Cable TV' ? 'numeric' : 'text'} value={customer} onChange={(e) => { setCustomer(e.target.value); setCustomerName('') }} placeholder={category === 'Electricity' ? 'Enter meter number' : category === 'Cable TV' ? 'Enter smartcard number' : 'Enter account ID'} />
                  <Button variant="outline" className="sm:mt-[27px] !rounded-xl" onClick={verifyCustomer}>Verify details</Button>
                </div>
                {customerName && <div className="flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4"><span className="grid h-10 w-10 place-items-center rounded-full bg-white text-brand-700"><BadgeCheck className="h-5 w-5" /></span><div><p className="text-[11px] font-bold uppercase tracking-wide text-ink-500">Mock account match</p><p className="font-black text-brand-800">{customerName}</p><p className="text-xs text-ink-500">Sample data only — not a real provider lookup</p></div></div>}
                {category === 'Electricity' && <Field label="Meter type">{(props) => <select {...props} value={meterType} onChange={(e) => setMeterType(e.target.value)} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4"><option>Prepaid</option><option>Postpaid</option></select>}</Field>}
                {plan ? (
                  <div><p className="mb-2 text-sm font-bold text-ink-700">{category} package</p><div className="grid gap-2 sm:grid-cols-3">{packages[category].map((item, index) => <button key={item.name} type="button" aria-pressed={packageIndex === index} onClick={() => setPackageIndex(index)} className={`rounded-2xl border p-3 text-left transition ${packageIndex === index ? 'border-brand-400 bg-brand-50 ring-2 ring-brand-100' : 'border-slate-200 hover:border-brand-200'}`}><strong className="block text-sm">{item.name}</strong><span className="mt-1 block text-xs text-ink-500">{item.description}</span><span className="mt-3 block text-sm font-black text-royal-900">{formatNaira(item.amount)}</span></button>)}</div></div>
                ) : <Input label="Amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && amountError ? amountError : undefined} placeholder="Enter amount" />}
                <MockOutcomeControl value={outcome} onChange={setOutcome} />
                {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
                <Button className="w-full !rounded-xl" disabled={!customerName || !amountKobo || Boolean(amountError) || (category === 'Electricity' && amountKobo < 10000)} onClick={openReview}>Review payment</Button>
              </div>
            </Card>
          </div>
          <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-royal-900 via-[#183a8b] to-[#176f7b] p-6 text-white shadow-card lg:sticky lg:top-28">
            <p className="text-xs font-bold uppercase tracking-wide text-white/60">Payment summary</p><p className="mt-2 text-3xl font-black">{formatNaira(amountKobo || 0)}</p>
            <div className="my-5 border-t border-white/15" />
            <div className="space-y-3 text-sm"><div className="flex justify-between gap-3"><span className="text-white/70">Service</span><strong>{category}</strong></div><div className="flex justify-between gap-3"><span className="text-white/70">Provider</span><strong className="text-right">{provider}</strong></div><div className="flex justify-between gap-3"><span className="text-white/70">Customer</span><strong>{customerName || 'Not verified'}</strong></div>{plan && <div className="flex justify-between gap-3"><span className="text-white/70">Package</span><strong>{plan.name}</strong></div>}{category === 'Electricity' && <div className="flex justify-between gap-3"><span className="text-white/70">Meter type</span><strong>{meterType}</strong></div>}</div>
            <div className="mt-5 rounded-2xl bg-white/10 p-4"><div className="flex justify-between"><span className="text-white/70">Mock fee</span><strong>₦0.00</strong></div><div className="mt-2 flex justify-between"><span className="font-bold">Wallet balance</span><strong>{formatNaira(state.balanceKobo)}</strong></div></div>
            <p className="mt-4 text-xs leading-relaxed text-white/60">A successful mock payment updates your local wallet. A failed result records the attempt but does not debit funds.</p>
          </section>
        </div>
      </div>
      <Modal open={review} onClose={() => setReview(false)} title="Review bill payment" description="Check the provider and account before confirming.">
        <dl className="divide-y divide-slate-100 text-sm"><div className="flex justify-between py-3"><dt>Category</dt><dd className="font-bold">{category}</dd></div><div className="flex justify-between py-3"><dt>Provider</dt><dd className="font-bold">{provider}</dd></div><div className="flex justify-between py-3"><dt>Customer</dt><dd className="font-bold">{customerName}</dd></div><div className="flex justify-between py-3"><dt>Account reference</dt><dd className="max-w-[60%] break-all text-right font-bold">{customer}</dd></div><div className="flex justify-between py-3"><dt>Amount</dt><dd className="font-bold">{formatNaira(amountKobo || 0)}</dd></div></dl>
        <div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Edit details</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Continue to PIN</Button></div>
      </Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={complete} actionLabel="Pay bill" />
      <Modal open={processing} dismissible={false} title="Processing mock payment"><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm text-ink-500">Processing your {category.toLowerCase()} payment…</p></div></Modal>
      <Modal open={Boolean(result)} onClose={() => setResult(null)} title={result?.ok ? 'Payment successful' : 'Payment failed'}><p className={result?.ok ? 'text-brand-700' : 'text-red-700'}>{result?.message}</p><Button className="mt-5 w-full" onClick={() => setResult(null)}>{result?.ok ? 'View receipt' : 'Close'}</Button></Modal>
      <ReceiptModal open={Boolean(receipt) && !result} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

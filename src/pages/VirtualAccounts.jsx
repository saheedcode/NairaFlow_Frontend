import { useRef, useState } from 'react'
import { ArrowDownToLine, Landmark, ShieldCheck, Wallet } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, Field, Input } from '../components/ui/index.js'
import { createMockIntentKey, useMockFinance } from '../context/MockFinanceContext.jsx'
import { parseNairaToKobo, formatNaira, MONEY_ERROR_MESSAGES } from '../lib/money.js'
import Modal from '../components/ui/Modal.jsx'
import PinModal from '../components/finance/PinModal.jsx'
import ReceiptModal from '../components/finance/ReceiptModal.jsx'
import MockFlowChrome from '../components/finance/MockFlowChrome.jsx'
import MockOutcomeControl from '../components/finance/MockOutcomeControl.jsx'

export default function VirtualAccounts() {
  const { state, fundWallet, createTransaction } = useMockFinance()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('Bank transfer')
  const [outcome, setOutcome] = useState('successful')
  const [review, setReview] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const processingRef = useRef(false)
  const intentKeyRef = useRef(createMockIntentKey())

  const parsed = parseNairaToKobo(amount)
  const error = parsed.error ? MONEY_ERROR_MESSAGES[parsed.error] : parsed.kobo < 10000 ? 'Minimum funding amount is ₦100.' : ''
  const currentStep = result || receipt ? 3 : review || pinOpen || processing ? 2 : 1

  function continueToPin() {
    if (!error) {
      intentKeyRef.current = createMockIntentKey()
      setReview(true)
    }
  }

  async function completeFunding() {
    if (processingRef.current) return
    processingRef.current = true
    setPinOpen(false)
    setReview(false)
    setProcessing(true)
    await new Promise((resolve) => setTimeout(resolve, 900))
    try {
      const tx = outcome === 'successful'
        ? fundWallet(parsed.kobo, method, intentKeyRef.current)
        : createTransaction({ type: 'funding', amount: parsed.kobo, fee: 0, totalDebit: 0, recipient: method, description: `Failed wallet funding via ${method}`, status: 'failed', failureMessage: 'The mock funding attempt failed.', idempotencyKey: intentKeyRef.current })
      setReceipt(tx)
      setResult({ ok: tx.status === 'successful', message: tx.status === 'successful' ? 'Wallet funded successfully.' : 'The mock funding attempt failed. No money was added.' })
    } catch (e) {
      setResult({ ok: false, message: e.message })
    } finally {
      setProcessing(false)
      processingRef.current = false
      intentKeyRef.current = createMockIntentKey()
    }
  }

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[1100px] space-y-6">
        <HeaderWash />
        <PageHeader icon={Landmark} title="Fund Wallet" subtitle="Add funds to your wallet in a few simple steps." />
        <MockFlowChrome current={currentStep} steps={['Funding details', 'Review', 'Confirm']} />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,.8fr)]">
          <Card className="!p-5 sm:!p-7">
            <div className="mb-6 flex items-start justify-between gap-3">
              <div><p className="text-xs font-extrabold uppercase tracking-[.14em] text-brand-700">Add money</p><h2 className="mt-1 text-xl font-black text-royal-900">How much would you like to add?</h2></div>
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-50 text-brand-700"><ArrowDownToLine className="h-5 w-5" /></span>
            </div>
            <div className="space-y-5">
              <Input label="Funding amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && error ? error : undefined} placeholder="Enter amount" hint="Minimum mock funding amount: ₦100." />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[1000,5000,10000,20000].map((value) => <button key={value} type="button" onClick={() => setAmount(String(value))} className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition ${amount === String(value) ? 'border-brand-400 bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-ink-700 hover:border-brand-300 hover:bg-brand-50'}`}>₦{value.toLocaleString()}</button>)}</div>
              <Field label="Funding method" required>
                {(p) => <select {...p} value={method} onChange={(e) => setMethod(e.target.value)} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 font-medium outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"><option>Bank transfer</option><option>Debit card</option><option>USSD</option></select>}
              </Field>
              <MockOutcomeControl value={outcome} onChange={setOutcome} />
              <Button className="w-full !rounded-xl" disabled={Boolean(error) || !amount} onClick={continueToPin}>Review funding <ArrowDownToLine className="h-4 w-4" /></Button>
            </div>
          </Card>
          <div className="space-y-4 lg:sticky lg:top-28">
            <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-royal-900 via-[#183a8b] to-[#176f7b] p-6 text-white shadow-card">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15"><Wallet className="h-5 w-5" /></span>
              <p className="mt-5 text-xs font-bold uppercase tracking-wide text-white/60">Current wallet balance</p>
              <p className="mt-1 text-3xl font-black">{formatNaira(state.balanceKobo)}</p>
              <div className="my-5 border-t border-white/15" />
              <div className="flex justify-between gap-3 text-sm"><span className="text-white/70">Funding amount</span><strong>{formatNaira(parsed.kobo || 0)}</strong></div>
              <div className="mt-3 flex justify-between gap-3 text-sm"><span className="text-white/70">Mock processing fee</span><strong>₦0.00</strong></div>
              <div className="mt-4 rounded-2xl bg-white/10 p-4"><p className="text-xs text-white/65">Balance after funding</p><p className="mt-1 text-xl font-black">{formatNaira(state.balanceKobo + (parsed.kobo || 0))}</p></div>
            </section>
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-soft"><div className="flex items-start gap-3"><ShieldCheck className="h-5 w-5 shrink-0 text-brand-600" /><p className="text-xs leading-relaxed text-ink-500"><strong className="text-ink-700">Local-only simulation.</strong> Funding is stored in this browser and does not charge a card or contact a bank.</p></div></div>
          </div>
        </div>
      </div>

      <Modal open={review} onClose={() => setReview(false)} title="Review funding" description="Confirm your mock wallet funding details.">
        <dl className="divide-y divide-slate-100 text-sm"><div className="flex justify-between py-3"><dt className="text-ink-500">Amount</dt><dd className="font-bold">{formatNaira(parsed.kobo || 0)}</dd></div><div className="flex justify-between py-3"><dt className="text-ink-500">Method</dt><dd className="font-bold">{method}</dd></div><div className="flex justify-between py-3"><dt className="text-ink-500">Fee</dt><dd className="font-bold">₦0.00</dd></div><div className="flex justify-between py-3"><dt className="text-ink-500">Mock result</dt><dd className="font-bold capitalize">{outcome}</dd></div></dl>
        <div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Back</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Confirm</Button></div>
      </Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={completeFunding} actionLabel="Fund wallet" />
      <Modal open={processing} dismissible={false} title="Processing funding" description="Please wait while the mock payment is processed."><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm font-semibold text-ink-500">Processing securely…</p></div></Modal>
      <Modal open={Boolean(result)} onClose={() => setResult(null)} title={result?.ok ? 'Funding successful' : 'Funding failed'}><p className={result?.ok ? 'text-brand-700' : 'text-red-700'}>{result?.message}</p><Button className="mt-5 w-full" onClick={() => setResult(null)}>{receipt ? 'View receipt' : 'Close'}</Button></Modal>
      <ReceiptModal open={Boolean(receipt) && !result} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

import { useState } from 'react'
import { Landmark, ShieldCheck } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, Field, Input } from '../components/ui/index.js'
import { useMockFinance } from '../context/MockFinanceContext.jsx'
import { parseNairaToKobo, formatNaira, MONEY_ERROR_MESSAGES } from '../lib/money.js'
import Modal from '../components/ui/Modal.jsx'
import PinModal from '../components/finance/PinModal.jsx'
import ReceiptModal from '../components/finance/ReceiptModal.jsx'

export default function VirtualAccounts() {
  const { state, fundWallet } = useMockFinance()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('Bank transfer')
  const [simulateFailure, setSimulateFailure] = useState(false)
  const [review, setReview] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState(null)
  const [receipt, setReceipt] = useState(null)

  const parsed = parseNairaToKobo(amount)
  const error = parsed.error ? MONEY_ERROR_MESSAGES[parsed.error] : parsed.kobo < 10000 ? 'Minimum funding amount is ₦100.' : ''

  function continueToPin() {
    if (!error) setReview(true)
  }

  async function completeFunding() {
    setPinOpen(false)
    setReview(false)
    setProcessing(true)
    await new Promise((resolve) => setTimeout(resolve, 900))
    if (simulateFailure) {
      setResult({ ok: false, message: 'This mock funding attempt failed. No money was added.' })
      setProcessing(false)
      return
    }
    try {
      const tx = fundWallet(parsed.kobo, method)
      setResult({ ok: true, message: 'Wallet funded successfully.' })
      setReceipt(tx)
    } catch (e) {
      setResult({ ok: false, message: e.message })
    }
    setProcessing(false)
  }

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[900px] space-y-6">
        <HeaderWash />
        <PageHeader icon={Landmark} title="Fund Wallet" subtitle="Add mock money to your NairaFlow wallet. No real payment provider is used." />
        <div className="grid gap-6 md:grid-cols-[1fr_280px]">
          <Card>
            <h2 className="text-lg font-extrabold">Funding details</h2>
            <div className="mt-5 space-y-5">
              <Input label="Amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && error ? error : undefined} placeholder="5,000" />
              <Field label="Funding method" required>
                {(p) => <select {...p} value={method} onChange={(e) => setMethod(e.target.value)} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 outline-none focus:border-brand-500"><option>Bank transfer</option><option>Debit card</option><option>USSD</option></select>}
              </Field>
              <label className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm"><input type="checkbox" checked={simulateFailure} onChange={(e) => setSimulateFailure(e.target.checked)} /> Simulate a failed funding attempt</label>
              <Button className="w-full" disabled={Boolean(error) || !amount} onClick={continueToPin}>Review funding</Button>
            </div>
          </Card>
          <Card>
            <span className="grid h-12 w-12 place-items-center rounded-full bg-brand-100 text-brand-700"><ShieldCheck className="h-6 w-6" /></span>
            <p className="mt-4 font-extrabold">Current balance</p>
            <p className="mt-1 text-2xl font-black text-royal-900">{formatNaira(state.balanceKobo)}</p>
            <p className="mt-4 text-xs text-ink-500">All funding is simulated locally and is saved in this browser.</p>
          </Card>
        </div>
      </div>

      <Modal open={review} onClose={() => setReview(false)} title="Review funding" description="Confirm your mock wallet funding details.">
        <dl className="divide-y divide-slate-100 text-sm"><div className="flex justify-between py-3"><dt className="text-ink-500">Amount</dt><dd className="font-bold">{formatNaira(parsed.kobo || 0)}</dd></div><div className="flex justify-between py-3"><dt className="text-ink-500">Method</dt><dd className="font-bold">{method}</dd></div><div className="flex justify-between py-3"><dt className="text-ink-500">Fee</dt><dd className="font-bold">₦0.00</dd></div></dl>
        <div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Back</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Confirm</Button></div>
      </Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={completeFunding} actionLabel="Fund wallet" />
      <Modal open={processing} dismissible={false} title="Processing funding" description="Please wait while the mock payment is processed."><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm font-semibold text-ink-500">Processing securely…</p></div></Modal>
      <Modal open={Boolean(result)} onClose={() => setResult(null)} title={result?.ok ? 'Funding successful' : 'Funding failed'}><p className={result?.ok ? 'text-brand-700' : 'text-red-700'}>{result?.message}</p><Button className="mt-5 w-full" onClick={() => { setResult(null); if (receipt) setReceipt(receipt) }}>View receipt</Button></Modal>
      <ReceiptModal open={Boolean(receipt)} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

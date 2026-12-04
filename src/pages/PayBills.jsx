import { useState } from 'react'
import { FileText, Zap } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, Field, Input } from '../components/ui/index.js'
import { useMockFinance } from '../context/MockFinanceContext.jsx'
import { formatNaira, parseNairaToKobo, MONEY_ERROR_MESSAGES } from '../lib/money.js'
import Modal from '../components/ui/Modal.jsx'
import PinModal from '../components/finance/PinModal.jsx'
import ReceiptModal from '../components/finance/ReceiptModal.jsx'

export default function PayBills() {
  const { state, debitTransaction } = useMockFinance()
  const [category, setCategory] = useState('Electricity')
  const [provider, setProvider] = useState('Ikeja Electric')
  const [customer, setCustomer] = useState('')
  const [amount, setAmount] = useState('')
  const [review, setReview] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  const parsed = parseNairaToKobo(amount)
  const amountError = parsed.error ? MONEY_ERROR_MESSAGES[parsed.error] : parsed.kobo > state.balanceKobo ? 'Insufficient available balance.' : ''

  function switchCategory(next) {
    setCategory(next)
    setProvider(next === 'Electricity' ? 'Ikeja Electric' : next === 'Cable TV' ? 'DSTV' : 'Spectranet')
    setCustomer('')
    setAmount('')
  }

  async function complete() {
    setPinOpen(false); setProcessing(true)
    await new Promise((resolve) => setTimeout(resolve, 850))
    try {
      const tx = debitTransaction({ type: 'bill', amount: parsed.kobo, fee: 0, totalDebit: parsed.kobo, recipient: `${provider} • ${customer}`, description: `${category} payment - ${provider}` })
      setReceipt(tx)
    } catch (e) { setError(e.message) }
    setProcessing(false)
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[900px] space-y-6">
        <HeaderWash /><PageHeader icon={FileText} title="Pay Bills" subtitle="Pay mock electricity, cable TV and internet bills." />
        <div className="grid gap-6 md:grid-cols-[220px_1fr]">
          <Card className="!p-3">
            {['Electricity','Cable TV','Internet'].map((c) => <button key={c} type="button" onClick={() => switchCategory(c)} className={`mb-2 w-full rounded-xl px-3 py-3 text-left text-sm font-bold ${category === c ? 'bg-brand-600 text-white' : 'hover:bg-slate-50'}`}>{c}</button>)}
          </Card>
          <Card>
            <h2 className="text-lg font-extrabold">{category} payment</h2>
            <div className="mt-5 space-y-5">
              <Field label="Provider"><select value={provider} onChange={(e) => setProvider(e.target.value)} className="h-12 w-full rounded-xl border border-slate-200 px-4">{(category === 'Electricity' ? ['Ikeja Electric','Eko Electric','AEDC','Kaduna Electric'] : category === 'Cable TV' ? ['DSTV','GOtv','Startimes'] : ['Spectranet','Smile','Swift']).map((p) => <option key={p}>{p}</option>)}</select></Field>
              <Input label={category === 'Electricity' ? 'Meter number' : category === 'Cable TV' ? 'Smartcard/IUC number' : 'Customer or account ID'} required value={customer} onChange={(e) => setCustomer(e.target.value)} />
              <Input label="Amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && amountError ? amountError : undefined} />
              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
              <div className="flex justify-between rounded-2xl bg-slate-50 p-4"><span className="text-sm">Total payment</span><strong>{formatNaira(parsed.kobo || 0)}</strong></div>
              <Button className="w-full" disabled={!customer || !parsed.kobo || Boolean(amountError)} onClick={() => setReview(true)}>Review payment</Button>
            </div>
          </Card>
        </div>
      </div>
      <Modal open={review} onClose={() => setReview(false)} title="Confirm bill payment"><dl className="divide-y divide-slate-100 text-sm"><div className="flex justify-between py-3"><dt>Category</dt><dd className="font-bold">{category}</dd></div><div className="flex justify-between py-3"><dt>Provider</dt><dd className="font-bold">{provider}</dd></div><div className="flex justify-between py-3"><dt>Customer</dt><dd className="font-bold">{customer}</dd></div><div className="flex justify-between py-3"><dt>Amount</dt><dd className="font-bold">{formatNaira(parsed.kobo || 0)}</dd></div></dl><div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Back</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Enter PIN</Button></div></Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={complete} actionLabel="Pay bill" />
      <Modal open={processing} dismissible={false} title="Processing bill payment"><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm text-ink-500">Paying your bill…</p></div></Modal>
      <ReceiptModal open={Boolean(receipt)} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

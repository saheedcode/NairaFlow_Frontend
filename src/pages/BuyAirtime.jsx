import { useMemo, useState } from 'react'
import { Smartphone, Zap } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, Field, Input } from '../components/ui/index.js'
import { useMockFinance } from '../context/MockFinanceContext.jsx'
import { formatNaira, parseNairaToKobo } from '../lib/money.js'
import Modal from '../components/ui/Modal.jsx'
import PinModal from '../components/finance/PinModal.jsx'
import ReceiptModal from '../components/finance/ReceiptModal.jsx'

const networks = ['MTN', 'Airtel', 'Glo', '9mobile']
const plansByNetwork = {
  MTN: [{ label: '1GB - 1 Day', price: 500, validity: '1 day' }, { label: '2GB - 2 Days', price: 1000, validity: '2 days' }, { label: '6GB - 7 Days', price: 2500, validity: '7 days' }, { label: '15GB - 30 Days', price: 5000, validity: '30 days' }],
  Airtel: [{ label: '1.5GB - 1 Day', price: 600, validity: '1 day' }, { label: '3GB - 7 Days', price: 1500, validity: '7 days' }, { label: '10GB - 30 Days', price: 4000, validity: '30 days' }],
  Glo: [{ label: '1.5GB - 1 Day', price: 500, validity: '1 day' }, { label: '4.5GB - 7 Days', price: 2000, validity: '7 days' }, { label: '12GB - 30 Days', price: 4500, validity: '30 days' }],
  '9mobile': [{ label: '1GB - 1 Day', price: 300, validity: '1 day' }, { label: '4GB - 7 Days', price: 1500, validity: '7 days' }, { label: '11GB - 30 Days', price: 4000, validity: '30 days' }],
}

export default function BuyAirtime() {
  const { state, debitTransaction } = useMockFinance()
  const [kind, setKind] = useState('airtime')
  const [network, setNetwork] = useState('MTN')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [planIndex, setPlanIndex] = useState(0)
  const [pinOpen, setPinOpen] = useState(false)
  const [review, setReview] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  const plans = plansByNetwork[network]
  const parsed = parseNairaToKobo(amount)
  const purchaseKobo = kind === 'airtime' ? (parsed.kobo || 0) : (plans[planIndex]?.price || 0) * 100
  const phoneValid = /^0\d{10}$/.test(phone)
  const balanceError = purchaseKobo > state.balanceKobo ? 'Insufficient available balance.' : ''

  async function complete() {
    setPinOpen(false)
    setProcessing(true)
    await new Promise((resolve) => setTimeout(resolve, 800))
    try {
      const plan = kind === 'data' ? plans[planIndex] : null
      const tx = debitTransaction({ type: kind, amount: purchaseKobo, fee: 0, totalDebit: purchaseKobo, recipient: phone, description: `${network} ${kind}${plan ? ` • ${plan.label}` : ''}`, network })
      setReceipt(tx)
    } catch (e) { setError(e.message) }
    setProcessing(false)
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[900px] space-y-6">
        <HeaderWash /><PageHeader icon={Smartphone} title="Buy Airtime & Data" subtitle="Purchase mock airtime or data for a Nigerian mobile number." />
        <Card>
          <div className="grid grid-cols-2 gap-2">{['airtime', 'data'].map((k) => <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-xl px-4 py-3 text-sm font-bold capitalize ${kind === k ? 'bg-brand-600 text-white' : 'bg-slate-50 text-ink'}`}>{k}</button>)}</div>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <Field label="Network"><select value={network} onChange={(e) => { setNetwork(e.target.value); setPlanIndex(0) }} className="h-12 w-full rounded-xl border border-slate-200 px-4">{networks.map((n) => <option key={n}>{n}</option>)}</select></Field>
            <Input label="Phone number" required inputMode="tel" maxLength={11} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="08012345678" />
            {kind === 'airtime' ? (
              <div className="md:col-span-2">
                <Input label="Airtime amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">{[100,200,500,1000,2000,5000].map((v) => <button key={v} type="button" onClick={() => setAmount(String(v))} className="rounded-xl bg-slate-50 px-2 py-2 text-xs font-bold hover:bg-brand-50">₦{v.toLocaleString()}</button>)}</div>
              </div>
            ) : (
              <div className="md:col-span-2">
                <p className="mb-2 text-sm font-bold">Data plan</p>
                <div className="grid gap-2 sm:grid-cols-2">{plans.map((plan, i) => <button key={plan.label} type="button" onClick={() => setPlanIndex(i)} className={`rounded-2xl border p-4 text-left ${planIndex === i ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}><strong>{plan.label}</strong><span className="mt-1 block text-sm text-ink-500">₦{plan.price.toLocaleString()} • {plan.validity}</span></button>)}</div>
              </div>
            )}
          </div>
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          {phone && !phoneValid && <p role="alert" className="mt-4 text-sm font-semibold text-red-600">Enter an 11-digit Nigerian phone number.</p>}
          {balanceError && <p role="alert" className="mt-3 text-sm font-semibold text-red-600">{balanceError}</p>}
          <div className="mt-6 rounded-2xl bg-slate-50 p-4"><div className="flex justify-between"><span>Purchase summary</span><strong>{formatNaira(purchaseKobo)}</strong></div></div>
          <Button className="mt-5 w-full" disabled={!phoneValid || purchaseKobo <= 0 || Boolean(balanceError)} onClick={() => setReview(true)}>Review purchase</Button>
        </Card>
      </div>
      <Modal open={review} onClose={() => setReview(false)} title="Confirm purchase"><p className="text-sm"><strong>{network} {kind}</strong> for <strong>{phone}</strong></p><p className="mt-2 text-2xl font-black text-royal-900">{formatNaira(purchaseKobo)}</p><div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Back</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Enter PIN</Button></div></Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={complete} actionLabel="Confirm purchase" />
      <Modal open={processing} dismissible={false} title="Processing purchase"><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm text-ink-500">Completing your top-up…</p></div></Modal>
      <ReceiptModal open={Boolean(receipt)} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

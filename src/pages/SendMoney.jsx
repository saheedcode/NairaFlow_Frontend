import { useMemo, useState } from 'react'
import { ContactRound, Send } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, Field, Input } from '../components/ui/index.js'
import { useMockFinance } from '../context/MockFinanceContext.jsx'
import { formatNaira, parseNairaToKobo, MONEY_ERROR_MESSAGES } from '../lib/money.js'
import Modal from '../components/ui/Modal.jsx'
import PinModal from '../components/finance/PinModal.jsx'
import ReceiptModal from '../components/finance/ReceiptModal.jsx'

const recipients = [
  { identifier: '08012345678', name: 'Ada Okafor', bank: 'NairaFlow' },
  { identifier: 'ada@nairaflow', name: 'Ada Okafor', bank: 'NairaFlow' },
  { identifier: '7012345678', name: 'Tunde Bello', bank: 'NairaFlow' },
  { identifier: 'tunde@nairaflow', name: 'Tunde Bello', bank: 'NairaFlow' },
]

export default function SendMoney() {
  const { state, debitTransaction } = useMockFinance()
  const [identifier, setIdentifier] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [bank, setBank] = useState('NairaFlow')
  const [review, setReview] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const recipient = useMemo(() => recipients.find((r) => r.identifier.toLowerCase() === identifier.trim().toLowerCase()), [identifier])
  const parsed = parseNairaToKobo(amount)
  const amountError = parsed.error ? MONEY_ERROR_MESSAGES[parsed.error] : parsed.kobo > state.balanceKobo ? 'Insufficient available balance.' : ''
  const fee = parsed.kobo ? 50 * 100 : 0
  const total = (parsed.kobo || 0) + fee

  async function complete() {
    setPinOpen(false)
    setProcessing(true)
    await new Promise((resolve) => setTimeout(resolve, 850))
    try {
      const tx = debitTransaction({ type: 'transfer', amount: parsed.kobo, fee, totalDebit: total, recipient: recipient.name, description: note || `Transfer to ${recipient.name}`, bank })
      setResult({ ok: true, message: 'Money sent successfully.' })
      setReceipt(tx)
    } catch (e) {
      setResult({ ok: false, message: e.message })
    }
    setProcessing(false)
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[900px] space-y-6">
        <HeaderWash /><PageHeader icon={Send} title="Send Money" subtitle="Send mock money to another NairaFlow user." />
        <Card>
          <div className="grid gap-5 md:grid-cols-2">
            <div className="md:col-span-2"><Input label="Recipient account or username" required prefix={<ContactRound className="h-5 w-5" />} value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="08012345678 or ada@nairaflow" /><p className={`mt-2 text-sm ${recipient ? 'font-bold text-brand-700' : 'text-ink-500'}`}>{recipient ? `Verified mock recipient: ${recipient.name}` : 'Try ada@nairaflow or 08012345678'}</p></div>
            <Field label="Recipient bank"><select value={bank} onChange={(e) => setBank(e.target.value)} className="h-12 w-full rounded-xl border border-slate-200 px-4"><option>NairaFlow</option><option>Access Bank</option><option>GTBank</option><option>UBA</option></select></Field>
            <Input label="Amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && amountError ? amountError : undefined} />
            <div className="md:col-span-2"><Input label="Description (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="For lunch" /></div>
          </div>
          <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-sm">
            <div className="flex justify-between py-1"><span>Transfer amount</span><strong>{formatNaira(parsed.kobo || 0)}</strong></div>
            <div className="flex justify-between py-1"><span>Transfer fee</span><strong>{formatNaira(fee)}</strong></div>
            <div className="flex justify-between border-t border-slate-200 py-2 text-base"><span className="font-bold">Total debit</span><strong>{formatNaira(total)}</strong></div>
            <div className="flex justify-between py-1"><span>Recipient receives</span><strong>{formatNaira(parsed.kobo || 0)}</strong></div>
          </div>
          <Button className="mt-5 w-full" disabled={!recipient || !parsed.kobo || Boolean(amountError)} onClick={() => setReview(true)}>Review transfer</Button>
        </Card>
      </div>
      <Modal open={review} onClose={() => setReview(false)} title="Confirm transfer" description="This is a local mock transfer. No real money will move.">
        <dl className="divide-y divide-slate-100 text-sm"><div className="flex justify-between py-3"><dt>Recipient</dt><dd className="font-bold">{recipient?.name}</dd></div><div className="flex justify-between py-3"><dt>Amount</dt><dd className="font-bold">{formatNaira(parsed.kobo || 0)}</dd></div><div className="flex justify-between py-3"><dt>Fee</dt><dd className="font-bold">{formatNaira(fee)}</dd></div><div className="flex justify-between py-3"><dt>Total debit</dt><dd className="font-bold">{formatNaira(total)}</dd></div></dl>
        <div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Back</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Enter PIN</Button></div>
      </Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={complete} actionLabel="Send money" />
      <Modal open={processing} dismissible={false} title="Processing transfer"><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm text-ink-500">Sending money…</p></div></Modal>
      <Modal open={Boolean(result)} onClose={() => setResult(null)} title={result?.ok ? 'Transfer successful' : 'Transfer failed'}><p className={result?.ok ? 'text-brand-700' : 'text-red-700'}>{result?.message}</p>{result?.ok && <Button className="mt-5 w-full" onClick={() => setResult(null)}>View receipt</Button>}</Modal>
      <ReceiptModal open={Boolean(receipt) && !result} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

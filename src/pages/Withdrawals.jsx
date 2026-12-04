import { useState } from 'react'
import { Landmark } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, Field, Input } from '../components/ui/index.js'
import { useMockFinance } from '../context/MockFinanceContext.jsx'
import { formatNaira, parseNairaToKobo, MONEY_ERROR_MESSAGES } from '../lib/money.js'
import Modal from '../components/ui/Modal.jsx'
import PinModal from '../components/finance/PinModal.jsx'
import ReceiptModal from '../components/finance/ReceiptModal.jsx'

const banks = ['Access Bank', 'GTBank', 'UBA', 'Zenith Bank', 'First Bank', 'Fidelity Bank', 'Moniepoint', 'OPay', 'PalmPay', 'Kuda']

export default function Withdrawals() {
  const { state, debitTransaction } = useMockFinance()
  const [bank, setBank] = useState('')
  const [account, setAccount] = useState('')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [review, setReview] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  const parsed = parseNairaToKobo(amount)
  const fee = parsed.kobo ? 10000 : 0
  const total = (parsed.kobo || 0) + fee

  function verify() {
    setError('')
    if (!bank) return setError('Select a bank.')
    if (!/^\d{10}$/.test(account)) return setError('Enter a 10-digit account number.')
    setName('Mock Account Holder')
  }

  async function complete() {
    setPinOpen(false)
    setProcessing(true)
    await new Promise((resolve) => setTimeout(resolve, 900))
    try {
      const tx = debitTransaction({ type: 'withdrawal', amount: parsed.kobo, fee, totalDebit: total, recipient: `${bank} • ${account}`, description: description || 'Mock bank withdrawal' })
      tx.status = 'successful'
      setReceipt(tx)
    } catch (e) {
      setError(e.message)
    }
    setProcessing(false)
  }

  const amountError = parsed.error ? MONEY_ERROR_MESSAGES[parsed.error] : total > state.balanceKobo ? 'Insufficient available balance.' : ''

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[900px] space-y-6">
        <HeaderWash /><PageHeader icon={Landmark} title="Withdraw to Bank" subtitle="Move mock wallet funds to a mock Nigerian bank account." />
        <div className="grid gap-6 md:grid-cols-[1fr_280px]">
          <Card>
            <div className="space-y-5">
              <Field label="Select bank" required><select value={bank} onChange={(e) => setBank(e.target.value)} className="h-12 w-full rounded-xl border border-slate-200 px-4"><option value="">Choose a bank</option>{banks.map((b) => <option key={b}>{b}</option>)}</select></Field>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]"><Input label="Account number" required inputMode="numeric" maxLength={10} value={account} onChange={(e) => setAccount(e.target.value.replace(/\D/g, ''))} placeholder="0123456789" /><Button variant="outline" className="sm:mt-[27px]" onClick={verify}>Verify account</Button></div>
              {name && <div className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm"><p className="text-xs text-ink-500">Mock account name</p><p className="font-black text-brand-700">{name}</p></div>}
              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
              <Input label="Withdrawal amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && amountError ? amountError : undefined} />
              <Input label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
              <div className="rounded-2xl bg-slate-50 p-4 text-sm">
                <div className="flex justify-between py-1"><span>Withdrawal amount</span><strong>{formatNaira(parsed.kobo || 0)}</strong></div>
                <div className="flex justify-between py-1"><span>Withdrawal fee</span><strong>{formatNaira(fee)}</strong></div>
                <div className="flex justify-between border-t border-slate-200 py-2"><span className="font-bold">Total wallet debit</span><strong>{formatNaira(total)}</strong></div>
                <div className="flex justify-between py-1"><span>Recipient receives</span><strong>{formatNaira(parsed.kobo || 0)}</strong></div>
              </div>
              <Button className="w-full" disabled={!name || !parsed.kobo || Boolean(amountError)} onClick={() => setReview(true)}>Review withdrawal</Button>
            </div>
          </Card>
          <Card><p className="text-sm font-bold text-ink-500">Available balance</p><p className="mt-2 text-2xl font-black text-royal-900">{formatNaira(state.balanceKobo)}</p></Card>
        </div>
      </div>
      <Modal open={review} onClose={() => setReview(false)} title="Review withdrawal"><dl className="divide-y divide-slate-100 text-sm"><div className="flex justify-between py-3"><dt>Bank</dt><dd className="font-bold">{bank}</dd></div><div className="flex justify-between py-3"><dt>Account</dt><dd className="font-bold">{account}</dd></div><div className="flex justify-between py-3"><dt>Amount</dt><dd className="font-bold">{formatNaira(parsed.kobo || 0)}</dd></div><div className="flex justify-between py-3"><dt>Total debit</dt><dd className="font-bold">{formatNaira(total)}</dd></div></dl><div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Back</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Enter PIN</Button></div></Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={complete} actionLabel="Withdraw" />
      <Modal open={processing} dismissible={false} title="Processing withdrawal"><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm text-ink-500">Withdrawing to bank…</p></div></Modal>
      <ReceiptModal open={Boolean(receipt)} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

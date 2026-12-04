import { useRef, useState } from 'react'
import { BadgeCheck, Building2, Landmark, Wallet } from 'lucide-react'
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

const banks = ['Access Bank', 'GTBank', 'UBA', 'Zenith Bank', 'First Bank', 'Fidelity Bank', 'Moniepoint', 'OPay', 'PalmPay', 'Kuda']

export default function Withdrawals() {
  const { state, debitTransaction, createTransaction } = useMockFinance()
  const [bank, setBank] = useState('')
  const [account, setAccount] = useState('')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [review, setReview] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [result, setResult] = useState(null)
  const [outcome, setOutcome] = useState('successful')
  const [error, setError] = useState('')
  const processingRef = useRef(false)
  const intentKeyRef = useRef(createMockIntentKey())
  const parsed = parseNairaToKobo(amount)
  const fee = parsed.kobo ? 10000 : 0
  const total = (parsed.kobo || 0) + fee
  const currentStep = result || receipt ? 3 : review || pinOpen || processing ? 2 : 1

  function openReview() {
    intentKeyRef.current = createMockIntentKey()
    setReview(true)
  }

  function verify() {
    setError('')
    if (!bank) return setError('Select a bank.')
    if (!/^\d{10}$/.test(account)) return setError('Enter a 10-digit account number.')
    setName('Mock Account Holder')
  }

  async function complete() {
    if (processingRef.current) return
    processingRef.current = true
    setPinOpen(false)
    setProcessing(true)
    await new Promise((resolve) => setTimeout(resolve, 900))
    try {
      const details = { type: 'withdrawal', amount: parsed.kobo, fee, totalDebit: total, recipient: `${bank} • ${account}`, description: description || 'Mock bank withdrawal', idempotencyKey: intentKeyRef.current }
      const tx = outcome === 'successful'
        ? debitTransaction(details)
        : createTransaction({ ...details, status: 'failed', failureMessage: 'The mock bank declined this withdrawal.' })
      setReceipt(tx)
      setResult({ ok: tx.status === 'successful', message: tx.status === 'successful' ? 'Mock withdrawal completed successfully.' : 'The mock bank declined the withdrawal. Your wallet was not debited.' })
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

  const amountError = parsed.error ? MONEY_ERROR_MESSAGES[parsed.error] : total > state.balanceKobo ? 'Insufficient available balance.' : ''

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1100px] space-y-6">
        <HeaderWash /><PageHeader icon={Landmark} title="Withdraw to Bank" subtitle="Transfer wallet funds to a mock bank account." />
        <MockFlowChrome current={currentStep} steps={['Bank details', 'Review', 'Confirm']} />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,.8fr)]">
          <Card className="!p-5 sm:!p-7">
            <div className="mb-6 flex items-start justify-between gap-3">
              <div><p className="text-xs font-extrabold uppercase tracking-[.14em] text-brand-700">Bank withdrawal</p><h2 className="mt-1 text-xl font-black text-royal-900">Where should we send it?</h2></div>
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-violet-50 text-violet-700"><Building2 className="h-5 w-5" /></span>
            </div>
            <div className="space-y-5">
              <Field label="Select bank" required>{(props) => <select {...props} value={bank} onChange={(e) => { setBank(e.target.value); setName('') }} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 font-medium outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"><option value="">Choose a bank</option>{banks.map((b) => <option key={b}>{b}</option>)}</select>}</Field>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]"><Input label="Account number" required inputMode="numeric" maxLength={10} value={account} onChange={(e) => { setAccount(e.target.value.replace(/\D/g, '')); setName('') }} placeholder="10-digit account number" hint="Verification uses mock account data only." /><Button variant="outline" className="sm:mt-[27px] !rounded-xl" onClick={verify}>Verify account</Button></div>
              {name && <div className="flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4"><span className="grid h-10 w-10 place-items-center rounded-full bg-white text-brand-700"><BadgeCheck className="h-5 w-5" /></span><div><p className="text-[11px] font-bold uppercase tracking-wide text-ink-500">Sample account match</p><p className="font-black text-brand-800">{name}</p><p className="text-xs text-ink-500">{bank} •••• {account.slice(-4)}</p></div></div>}
              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
              <div className="grid gap-5 sm:grid-cols-2"><Input label="Withdrawal amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && amountError ? amountError : undefined} placeholder="0.00" /><Input label={<>Description <span className="font-medium text-ink-400">(optional)</span></>} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Monthly savings" /></div>
              <MockOutcomeControl value={outcome} onChange={setOutcome} />
              <Button className="w-full !rounded-xl" disabled={!name || !parsed.kobo || Boolean(amountError)} onClick={openReview}>Review withdrawal</Button>
            </div>
          </Card>
          <div className="space-y-4 lg:sticky lg:top-28">
            <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-royal-900 via-[#183a8b] to-[#176f7b] p-6 text-white shadow-card">
              <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15"><Wallet className="h-5 w-5" /></span><div><p className="text-xs font-bold uppercase tracking-wide text-white/60">Available balance</p><p className="text-xl font-black">{formatNaira(state.balanceKobo)}</p></div></div>
              <div className="my-5 border-t border-white/15" /><p className="text-sm text-white/65">Withdrawal summary</p><p className="mt-1 text-3xl font-black">{formatNaira(parsed.kobo || 0)}</p>
              <div className="mt-5 space-y-3 text-sm"><div className="flex justify-between"><span className="text-white/70">Mock withdrawal fee</span><strong>{formatNaira(fee)}</strong></div><div className="flex justify-between"><span className="text-white/70">Amount to bank</span><strong>{formatNaira(parsed.kobo || 0)}</strong></div><div className="flex justify-between border-t border-white/15 pt-3"><span className="font-bold">Total wallet debit</span><strong className="text-lg">{formatNaira(total)}</strong></div></div>
            </section>
            <div className="rounded-2xl border border-slate-100 bg-white p-4 text-xs leading-relaxed text-ink-500 shadow-soft"><strong className="text-ink-700">Mock bank verification:</strong> the displayed account name is sample UI data, not a real bank lookup.</div>
          </div>
        </div>
      </div>
      <Modal open={review} onClose={() => setReview(false)} title="Review withdrawal"><dl className="divide-y divide-slate-100 text-sm"><div className="flex justify-between py-3"><dt>Bank</dt><dd className="font-bold">{bank}</dd></div><div className="flex justify-between py-3"><dt>Account</dt><dd className="font-bold">{account}</dd></div><div className="flex justify-between py-3"><dt>Amount</dt><dd className="font-bold">{formatNaira(parsed.kobo || 0)}</dd></div><div className="flex justify-between py-3"><dt>Total debit</dt><dd className="font-bold">{formatNaira(total)}</dd></div></dl><p className="mt-4 text-xs text-ink-500">Test outcome: <strong className="capitalize text-ink-700">{outcome}</strong></p><div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Edit details</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Enter PIN</Button></div></Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={complete} actionLabel="Withdraw" />
      <Modal open={processing} dismissible={false} title="Processing withdrawal"><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm text-ink-500">Withdrawing to bank…</p></div></Modal>
      <Modal open={Boolean(result)} onClose={() => setResult(null)} title={result?.ok ? 'Withdrawal successful' : 'Withdrawal failed'}><p className={result?.ok ? 'text-brand-700' : 'text-red-700'}>{result?.message}</p><Button className="mt-5 w-full" onClick={() => setResult(null)}>{receipt ? 'View receipt' : 'Close'}</Button></Modal>
      <ReceiptModal open={Boolean(receipt) && !result} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

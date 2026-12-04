import { useMemo, useRef, useState } from 'react'
import { ArrowDownLeft, ContactRound, Send, Sparkles, UserRound } from 'lucide-react'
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

const recipients = [
  { identifier: '08012345678', name: 'Ada Okafor', bank: 'NairaFlow' },
  { identifier: 'ada@nairaflow', name: 'Ada Okafor', bank: 'NairaFlow' },
  { identifier: '7012345678', name: 'Tunde Bello', bank: 'NairaFlow' },
  { identifier: 'tunde@nairaflow', name: 'Tunde Bello', bank: 'NairaFlow' },
]

export default function SendMoney() {
  const { state, debitTransaction, createTransaction } = useMockFinance()
  const [identifier, setIdentifier] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [bank, setBank] = useState('NairaFlow')
  const [review, setReview] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [outcome, setOutcome] = useState('successful')
  const processingRef = useRef(false)
  const intentKeyRef = useRef(createMockIntentKey())
  const recipient = useMemo(() => recipients.find((r) => r.identifier.toLowerCase() === identifier.trim().toLowerCase()), [identifier])
  const parsed = parseNairaToKobo(amount)
  const fee = parsed.kobo ? 50 * 100 : 0
  const total = (parsed.kobo || 0) + fee
  const amountError = parsed.error ? MONEY_ERROR_MESSAGES[parsed.error] : total > state.balanceKobo ? 'Insufficient available balance including fee.' : ''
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
    await new Promise((resolve) => setTimeout(resolve, 850))
    try {
      const details = { type: 'transfer', amount: parsed.kobo, fee, totalDebit: total, recipient: recipient.name, description: note || `Transfer to ${recipient.name}`, bank, idempotencyKey: intentKeyRef.current }
      const tx = outcome === 'successful'
        ? debitTransaction(details)
        : createTransaction({ ...details, status: 'failed', failureMessage: 'The mock transfer was declined.' })
      setResult({ ok: tx.status === 'successful', message: tx.status === 'successful' ? 'Money sent successfully.' : 'The mock transfer failed. No money was deducted.' })
      setReceipt(tx)
    } catch (e) {
      if (e.transaction) setReceipt(e.transaction)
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
        <HeaderWash /><PageHeader icon={Send} title="Send Money" subtitle="Fast, clear transfers to NairaFlow users." />
        <MockFlowChrome current={currentStep} steps={['Recipient & amount', 'Review', 'Confirm']} />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,.8fr)]">
          <Card className="!p-5 sm:!p-7">
            <div className="mb-6 flex items-start justify-between gap-3">
              <div><p className="text-xs font-extrabold uppercase tracking-[.14em] text-brand-700">New transfer</p><h2 className="mt-1 text-xl font-black text-royal-900">Who are you sending to?</h2></div>
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-50 text-royal"><Send className="h-5 w-5" /></span>
            </div>
            <div className="space-y-5">
              <Input label="Recipient account or username" required prefix={<ContactRound className="h-5 w-5" />} value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Phone number or username" hint="Use one of the sample recipients below." />
              <div className="flex flex-wrap gap-2">
                {recipients.filter((r, i) => i % 2 === 0).map((r) => <button key={r.identifier} type="button" onClick={() => setIdentifier(r.identifier)} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-ink-700 transition hover:border-brand-300 hover:bg-brand-50"><UserRound className="h-3.5 w-3.5 text-brand-700" />{r.name}</button>)}
              </div>
              {identifier && <div className={`flex items-center gap-3 rounded-2xl border p-3 ${recipient ? 'border-brand-100 bg-brand-50' : 'border-slate-100 bg-slate-50'}`}>
                <span className={`grid h-10 w-10 place-items-center rounded-full ${recipient ? 'bg-white text-brand-700' : 'bg-white text-ink-400'}`}><UserRound className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1"><p className="text-xs text-ink-500">{recipient ? 'Sample recipient found' : 'Searching sample contacts'}</p><p className={`truncate text-sm font-extrabold ${recipient ? 'text-brand-800' : 'text-ink-500'}`}>{recipient ? recipient.name : 'No mock recipient matched yet'}</p></div>
                {recipient && <span className="rounded-full bg-brand-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-brand-700">Mock match</span>}
              </div>}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Recipient bank">{(props) => <select {...props} value={bank} onChange={(e) => setBank(e.target.value)} className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 font-medium outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"><option>NairaFlow</option><option>Access Bank</option><option>GTBank</option><option>UBA</option></select>}</Field>
                <Input label="Amount" required prefix="₦" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} error={amount && amountError ? amountError : undefined} placeholder="0.00" />
              </div>
              <Input label={<>Description <span className="font-medium text-ink-400">(optional)</span></>} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What is this transfer for?" />
              <MockOutcomeControl value={outcome} onChange={setOutcome} />
            </div>
          </Card>
          <div className="space-y-4 lg:sticky lg:top-28">
            <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-royal-900 via-[#183a8b] to-[#176f7b] p-6 text-white shadow-card">
              <div className="flex items-center justify-between"><span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">Transfer summary</span><Sparkles className="h-5 w-5 text-brand-300" /></div>
              <p className="mt-6 text-sm text-white/65">You are sending</p>
              <p className="mt-1 text-3xl font-black">{formatNaira(parsed.kobo || 0)}</p>
              <div className="my-5 border-t border-white/15" />
              <div className="space-y-3 text-sm"><div className="flex justify-between gap-3"><span className="text-white/70">Recipient</span><span className="text-right font-bold">{recipient?.name || 'Not selected'}</span></div><div className="flex justify-between"><span className="text-white/70">Transfer fee</span><span className="font-bold">{formatNaira(fee)}</span></div><div className="flex justify-between"><span className="text-white/70">Recipient gets</span><span className="font-bold">{formatNaira(parsed.kobo || 0)}</span></div></div>
              <div className="mt-5 rounded-2xl bg-white/10 p-4"><div className="flex justify-between gap-3"><span className="font-bold">Total debit</span><span className="text-lg font-black">{formatNaira(total)}</span></div><p className="mt-1 text-xs text-white/60">Wallet balance: {formatNaira(state.balanceKobo)}</p></div>
              <Button className="mt-5 w-full !rounded-xl !bg-white !text-royal-900 !shadow-none hover:!bg-brand-50" disabled={!recipient || !parsed.kobo || Boolean(amountError)} onClick={openReview}>Review transfer <ArrowDownLeft className="h-4 w-4 rotate-180" /></Button>
            </section>
            <div className="rounded-2xl border border-slate-100 bg-white p-4 text-xs leading-relaxed text-ink-500 shadow-soft"><strong className="text-ink-700">Safe demo:</strong> confirm the recipient and total before you continue. Transfers are simulated in this browser.</div>
          </div>
        </div>
      </div>
      <Modal open={review} onClose={() => setReview(false)} title="Confirm transfer" description="This is a local mock transfer. No real money will move.">
        <dl className="divide-y divide-slate-100 text-sm"><div className="flex justify-between py-3"><dt>Recipient</dt><dd className="font-bold">{recipient?.name}</dd></div><div className="flex justify-between py-3"><dt>Amount</dt><dd className="font-bold">{formatNaira(parsed.kobo || 0)}</dd></div><div className="flex justify-between py-3"><dt>Fee</dt><dd className="font-bold">{formatNaira(fee)}</dd></div><div className="flex justify-between py-3"><dt>Total debit</dt><dd className="font-bold">{formatNaira(total)}</dd></div></dl>
        <p className="mb-4 text-xs text-ink-500">Test outcome: <strong className="capitalize text-ink-700">{outcome}</strong></p><div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setReview(false)}>Back</Button><Button className="flex-1" onClick={() => { setReview(false); setPinOpen(true) }}>Enter PIN</Button></div>
      </Modal>
      <PinModal open={pinOpen} onClose={() => setPinOpen(false)} onSuccess={complete} actionLabel="Send money" />
      <Modal open={processing} dismissible={false} title="Processing transfer"><div className="py-6 text-center"><span className="mx-auto block h-10 w-10 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /><p className="mt-4 text-sm text-ink-500">Sending money…</p></div></Modal>
      <Modal open={Boolean(result)} onClose={() => setResult(null)} title={result?.ok ? 'Transfer successful' : 'Transfer failed'}><p className={result?.ok ? 'text-brand-700' : 'text-red-700'}>{result?.message}</p><Button className="mt-5 w-full" onClick={() => setResult(null)}>{result?.ok || receipt ? 'View receipt' : 'Close'}</Button></Modal>
      <ReceiptModal open={Boolean(receipt) && !result} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

import Modal from '../ui/Modal.jsx'
import Button from '../ui/Button.jsx'
import { formatNaira } from '../../lib/money.js'

export function formatKobo(kobo) {
  return formatNaira(Number(kobo) || 0)
}

export default function ReceiptModal({ open, transaction, onClose }) {
  if (!transaction) return null
  return (
    <Modal open={open} onClose={onClose} title="Transaction receipt" printable>
      <div id="receipt" className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="text-center">
          <p className="text-sm font-bold text-brand-600">NAIRAFLOW MOCK RECEIPT</p>
          <p className="mt-2 text-3xl font-black text-royal-900">{formatKobo(transaction.amount)}</p>
          <p className="mt-1 text-sm font-semibold capitalize text-ink-500">{transaction.status}</p>
        </div>
        <dl className="mt-5 divide-y divide-slate-100 text-sm">
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-500">Reference</dt><dd className="break-all text-right font-bold">{transaction.reference}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-500">Type</dt><dd className="text-right font-bold capitalize">{transaction.type}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-500">Recipient</dt><dd className="text-right font-bold">{transaction.recipient || '—'}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-500">Fee</dt><dd className="font-bold">{formatKobo(transaction.fee)}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-500">Total debit</dt><dd className="font-bold">{formatKobo(transaction.totalDebit)}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-ink-500">Date</dt><dd className="text-right font-bold">{new Date(transaction.createdAt).toLocaleString()}</dd></div>
        </dl>
      </div>
      <div className="mt-5 flex gap-3 no-print">
        <Button variant="outline" className="flex-1" onClick={() => window.print()}>Print receipt</Button>
        <Button className="flex-1" onClick={onClose}>Done</Button>
      </div>
    </Modal>
  )
}

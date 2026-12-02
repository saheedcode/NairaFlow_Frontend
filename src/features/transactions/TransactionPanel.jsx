import { Flag, Printer } from 'lucide-react'
import { Button, CopyButton, Modal, useToast } from '../../components/ui/index.js'
import StatusPill from '../../components/ui/StatusPill.jsx'
import { formatNaira } from '../../lib/money.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { statusLabel } from '../../lib/statuses.js'
import { typeLabel } from '../dashboard/adapters.js'
import { amountView } from './adapters.js'

const money = (kobo) => (kobo === null || kobo === undefined ? '—' : formatNaira(kobo))
const DIRECTION_TEXT = { in: 'Money in (credit)', out: 'Money out (debit)' }

function Row({ label, children, testId }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className="min-w-0 break-words text-right font-bold" data-testid={testId}>{children}</dd>
    </div>
  )
}

/**
 * The printable receipt. id="receipt" is what the print stylesheet in index.css isolates, so nothing outside this
 * element (buttons, header, sidebar, the dialog frame) reaches the paper.
 * Every value is what the backend returned for this row: nothing is computed. Text is rendered as plain text.
 * @param {{ tx: ReturnType<import('./adapters.js').normalizeRow> }} props
 */
export function TransactionReceipt({ tx }) {
  const av = amountView(tx)
  return (
    <section id="receipt" aria-label="Transaction receipt" className="rounded-2xl bg-white">
      <p className="mb-3 hidden text-lg font-extrabold print:block">NairaFlow transaction receipt</p>
      <div className="flex flex-col items-center pb-4 text-center">
        <p className="text-sm font-medium text-ink-500">{typeLabel(tx.type)}</p>
        <p className="mt-1 text-3xl font-extrabold tracking-tight text-royal-900" data-testid="receipt-amount">
          <span className="sr-only">{av.sr}</span>{av.sign}{money(tx.amountKobo)}
        </p>
        <div className="mt-2"><StatusPill status={tx.status} /></div>
      </div>
      <dl className="divide-y divide-slate-100 rounded-2xl bg-slate-50 px-4 ring-1 ring-slate-100">
        <Row label="Reference" testId="receipt-reference">{tx.reference || '—'}</Row>
        <Row label="Transaction ID" testId="receipt-id">{tx.id || '—'}</Row>
        <Row label="Date">{formatLagosDateTime(tx.createdAt) || '—'}</Row>
        <Row label="Type">{typeLabel(tx.type)}</Row>
        <Row label="Direction">{DIRECTION_TEXT[tx.direction] || '—'}</Row>
        <Row label="Amount">{money(tx.amountKobo)}</Row>
        <Row label="Balance after" testId="receipt-balance">{money(tx.balanceAfterKobo)}</Row>
        <Row label="Description">{tx.description || '—'}</Row>
        <Row label="Status">{statusLabel(tx.status)}</Row>
      </dl>
    </section>
  )
}

/**
 * Details dialog for one row of the Transactions list. There is no transaction detail endpoint, so this is built from
 * the row that was already fetched. "Report a problem" stays disabled because disputes are not available yet.
 * @param {{ tx: object|null, onClose: () => void }} props
 */
export default function TransactionPanel({ tx, onClose }) {
  const toast = useToast()
  return (
    <Modal open={Boolean(tx)} onClose={onClose} title="Transaction details" printable className="!max-w-lg">
      {tx && (
        <div className="space-y-4">
          <TransactionReceipt tx={tx} />
          <div className="no-print flex flex-wrap items-center gap-2">
            {tx.reference && (
              <CopyButton value={tx.reference} label="Copy reference" className="!bg-blue-50" onResult={(ok) => (ok ? toast.success('Reference copied') : toast.error("Couldn't copy the reference."))} />
            )}
            <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" /> Print / Save as PDF
            </Button>
            <Button variant="outline" className="!px-4 !py-2 text-xs" disabled aria-describedby="tx-report-note">
              <Flag className="h-4 w-4" aria-hidden="true" /> Report a problem
            </Button>
          </div>
          <p id="tx-report-note" className="no-print text-xs text-ink-500">Reporting a problem is not available yet. Disputes are coming later.</p>
          <div className="no-print flex justify-end">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </div>
      )}
    </Modal>
  )
}

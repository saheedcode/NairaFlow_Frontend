import { useMemo, useState } from 'react'
import { ArrowLeftRight, Download } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, EmptyState, Input } from '../components/ui/index.js'
import { useMockFinance } from '../context/MockFinanceContext.jsx'
import { formatNaira } from '../lib/money.js'
import Modal from '../components/ui/Modal.jsx'
import ReceiptModal from '../components/finance/ReceiptModal.jsx'

export default function Transactions() {
  const { state } = useMockFinance()
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [status, setStatus] = useState('all')
  const [date, setDate] = useState('')
  const [selected, setSelected] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const rows = useMemo(() => state.transactions.filter((tx) => {
    const haystack = `${tx.reference} ${tx.description} ${tx.recipient} ${tx.type}`.toLowerCase()
    return (type === 'all' || tx.type === type) && (status === 'all' || tx.status === status) && (!date || tx.createdAt.slice(0,10) === date) && (!search || haystack.includes(search.toLowerCase()))
  }), [state.transactions, search, type, status, date])

  function exportCsv() {
    const header = 'Reference,Type,Amount,Fee,Status,Date\n'
    const body = rows.map((tx) => [tx.reference, tx.type, tx.amount, tx.fee, tx.status, tx.createdAt].join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([header + body], { type: 'text/csv' }))
    const link = document.createElement('a'); link.href = url; link.download = 'nairaflow-transactions.csv'; link.click(); URL.revokeObjectURL(url)
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1280px] space-y-6">
        <HeaderWash /><PageHeader icon={ArrowLeftRight} title="Transaction History" subtitle="Search and filter all mock wallet activity." ><Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4" /> Export CSV</Button></PageHeader>
        <Card>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input label="Search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Reference or recipient" />
            <label className="text-sm font-bold text-ink-700">Type<select value={type} onChange={(e) => setType(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3 font-normal"><option value="all">All types</option>{['funding','transfer','withdrawal','airtime','data','bill'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label className="text-sm font-bold text-ink-700">Status<select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3 font-normal"><option value="all">All statuses</option><option value="successful">Successful</option><option value="pending">Pending</option><option value="failed">Failed</option></select></label>
            <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </Card>
        <Card className="!p-0 overflow-hidden">
          {rows.length === 0 ? <EmptyState icon={ArrowLeftRight} title="No transactions found" description="Try changing your filters." /> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-ink-500"><tr><th className="px-5 py-3">Transaction</th><th className="px-5 py-3">Reference</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Amount</th></tr></thead><tbody>{rows.map((tx) => <tr key={tx.id} className="border-t border-slate-100"><td className="px-5 py-4"><button type="button" onClick={() => setSelected(tx)} className="text-left font-bold text-royal underline"><span className="block capitalize">{tx.description || tx.type}</span><span className="block text-xs font-normal text-ink-500">{new Date(tx.createdAt).toLocaleString()}</span></button></td><td className="px-5 py-4 font-mono text-xs">{tx.reference}</td><td className="px-5 py-4"><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold capitalize">{tx.status}</span></td><td className="px-5 py-4 text-right font-black">{tx.type === 'funding' ? '+' : '-'}{formatNaira(tx.type === 'funding' ? tx.amount : tx.totalDebit)}</td></tr>)}</tbody></table></div>}
        </Card>
      </div>
      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Transaction details"><dl className="divide-y divide-slate-100 text-sm">{selected && [['Reference',selected.reference],['Type',selected.type],['Amount',formatNaira(selected.amount)],['Fee',formatNaira(selected.fee)],['Status',selected.status],['Recipient',selected.recipient],['Date',new Date(selected.createdAt).toLocaleString()]].map(([k,v]) => <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-ink-500">{k}</dt><dd className="text-right font-bold">{v}</dd></div>)}</dl>{selected && <Button className="mt-5 w-full" onClick={() => { setReceipt(selected); setSelected(null) }}>View / print receipt</Button>}</Modal>
      <ReceiptModal open={Boolean(receipt)} transaction={receipt} onClose={() => setReceipt(null)} />
    </DashboardLayout>
  )
}

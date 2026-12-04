import { useState } from 'react'
import { Bell, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, EmptyState } from '../components/ui/index.js'
import { useMockFinance } from '../context/MockFinanceContext.jsx'

export default function Notifications() {
  const { state, markRead, markAllRead, deleteNotification } = useMockFinance()
  const [filter, setFilter] = useState('all')
  const unread = state.notifications.filter((n) => !n.read).length
  const rows = state.notifications.filter((n) => filter === 'all' || n.type === filter)
  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[900px] space-y-6">
        <HeaderWash /><PageHeader icon={Bell} title="Notifications" subtitle={`${unread} unread notification${unread === 1 ? '' : 's'}`} ><Button variant="outline" disabled={!unread} onClick={markAllRead}>Mark all read</Button></PageHeader>
        <div className="flex flex-wrap gap-2">{['all','transaction','security','system'].map((f) => <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-4 py-2 text-sm font-bold capitalize ${filter === f ? 'bg-royal-900 text-white' : 'bg-white text-ink ring-1 ring-slate-200'}`}>{f}</button>)}</div>
        {rows.length === 0 ? <Card><EmptyState icon={Bell} title="No notifications" description="New account activity will appear here." /></Card> : <div className="space-y-3">{rows.map((n) => <Card key={n.id} className={`relative !p-4 ${n.read ? '' : '!ring-2 !ring-brand-100'}`}>
          <div className="flex items-start gap-3">
            <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${n.read ? 'bg-slate-200' : 'bg-brand-500'}`} />
            <div className="min-w-0 flex-1">
              {n.link ? <Link to={n.link} onClick={() => markRead(n.id)} className="block font-extrabold text-royal-900 hover:underline">{n.title}</Link> : <button type="button" onClick={() => markRead(n.id)} className="font-extrabold text-royal-900">{n.title}</button>}
              <p className="mt-1 text-sm text-ink-700">{n.body}</p><p className="mt-2 text-xs text-ink-500">{new Date(n.createdAt).toLocaleString()}</p>
            </div>
            <button type="button" onClick={() => deleteNotification(n.id)} aria-label={`Delete ${n.title}`} className="rounded-lg p-2 text-ink-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
          </div>
        </Card>)}</div>}
      </div>
    </DashboardLayout>
  )
}

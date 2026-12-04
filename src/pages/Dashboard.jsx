import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, ArrowLeftRight, Bell, Eye, EyeOff, Landmark, Plus, Send, Smartphone, Wallet, Zap } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card } from '../components/dashboard/ui.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useMockFinance } from '../context/MockFinanceContext.jsx'
import { formatNaira } from '../lib/money.js'

const quickActions = [
  { label: 'Fund Wallet', to: '/dashboard/virtual', icon: Plus, tint: 'bg-brand-100 text-brand-700' },
  { label: 'Send Money', to: '/dashboard/send', icon: Send, tint: 'bg-blue-100 text-blue-700' },
  { label: 'Withdraw', to: '/dashboard/withdrawals', icon: Landmark, tint: 'bg-violet-100 text-violet-700' },
  { label: 'Buy Airtime', to: '/dashboard/airtime', icon: Smartphone, tint: 'bg-amber-100 text-amber-700' },
  { label: 'Buy Data', to: '/dashboard/airtime', icon: Zap, tint: 'bg-cyan-100 text-cyan-700' },
  { label: 'Pay Bills', to: '/dashboard/bills', icon: ArrowLeftRight, tint: 'bg-rose-100 text-rose-700' },
]

export default function Dashboard() {
  const { user } = useAuth()
  const { state } = useMockFinance()
  const [hidden, setHidden] = useState(false)
  const totals = useMemo(() => state.transactions.filter((tx) => tx.status === 'successful').reduce((acc, tx) => {
    if (tx.type === 'funding') acc.received += tx.amount
    else acc.sent += tx.totalDebit
    if (tx.type === 'withdrawal') acc.withdrawals += tx.amount
    if (tx.type === 'airtime' || tx.type === 'data' || tx.type === 'bill') acc.earnings += tx.amount
    return acc
  }, { received: 0, sent: 0, withdrawals: 0, earnings: 0 }), [state.transactions])
  const recent = state.transactions.slice(0, 5)
  const unread = state.notifications.filter((n) => !n.read).length

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1280px] space-y-6">
        <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
          <div className="rounded-3xl bg-gradient-to-br from-royal-900 via-[#14358b] to-brand-600 p-6 text-white shadow-card sm:p-8">
            <p className="text-sm font-semibold text-white/75">Good day, {user?.full_name || user?.name || 'NairaFlow user'} 👋</p>
            <div className="mt-5 flex items-end justify-between gap-4">
              <div><p className="text-sm text-white/70">Available balance</p><p className="mt-1 text-3xl font-black sm:text-4xl">{hidden ? '₦ ••••••' : formatNaira(state.balanceKobo)}</p></div>
              <button type="button" onClick={() => setHidden((v) => !v)} aria-label={hidden ? 'Show balance' : 'Hide balance'} className="grid h-11 w-11 place-items-center rounded-full bg-white/15 hover:bg-white/25">
                {hidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
            <Link to="/dashboard/virtual" className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-royal-900"><Plus className="h-4 w-4" /> Add money</Link>
          </div>
          <Card className="flex flex-col justify-between">
            <div className="flex items-center justify-between"><p className="font-extrabold">Notifications</p><Bell className="h-5 w-5 text-royal" /></div>
            <div className="mt-4"><p className="text-3xl font-black text-royal-900">{unread}</p><p className="text-sm text-ink-500">unread</p></div>
            <Link to="/dashboard/notifications" className="mt-4 text-sm font-bold text-royal underline">View notifications</Link>
          </Card>
        </div>

        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Account statistics">
          {[['Total received', totals.received, ArrowDownToLine, 'bg-brand-100 text-brand-700'], ['Total sent', totals.sent, Send, 'bg-blue-100 text-blue-700'], ['Withdrawals', totals.withdrawals, Landmark, 'bg-violet-100 text-violet-700'], ['Purchases', totals.earnings, Wallet, 'bg-amber-100 text-amber-700']].map(([label, value, Icon, tint]) => (
            <Card key={label} className="!p-4">
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${tint}`}><Icon className="h-5 w-5" /></span>
              <p className="mt-3 text-xs font-bold text-ink-500">{label}</p>
              <p className="mt-1 text-lg font-black text-royal-900">{formatNaira(value)}</p>
            </Card>
          ))}
        </section>

        <Card>
          <div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">Quick actions</h2><Zap className="h-5 w-5 text-brand-600" /></div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {quickActions.map(({ label, to, icon: Icon, tint }) => (
              <Link key={label} to={to} className="flex min-h-24 flex-col items-center justify-center rounded-2xl border border-slate-100 px-2 text-center transition hover:-translate-y-1 hover:shadow-card">
                <span className={`grid h-11 w-11 place-items-center rounded-full ${tint}`}><Icon className="h-5 w-5" /></span>
                <span className="mt-2 text-xs font-bold text-ink-700">{label}</span>
              </Link>
            ))}
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <Card>
            <div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">Recent transactions</h2><Link to="/dashboard/transactions" className="text-sm font-bold text-royal underline">View all</Link></div>
            {recent.length ? <div className="mt-4 divide-y divide-slate-100">{recent.map((tx) => (
              <div key={tx.id} className="flex items-center gap-3 py-3">
                <span className={`grid h-10 w-10 place-items-center rounded-full ${tx.type === 'funding' ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-royal'}`}><ArrowLeftRight className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1"><p className="truncate font-bold capitalize">{tx.description || tx.type}</p><p className="text-xs text-ink-500">{new Date(tx.createdAt).toLocaleString()}</p></div>
                <div className="text-right"><p className={`font-black ${tx.type === 'funding' ? 'text-brand-700' : 'text-ink'}`}>{tx.type === 'funding' ? '+' : '-'}{formatNaira(tx.type === 'funding' ? tx.amount : tx.totalDebit)}</p><p className="text-xs capitalize text-ink-500">{tx.status}</p></div>
              </div>
            ))}</div> : <p className="mt-4 text-sm text-ink-500">No transactions yet.</p>}
          </Card>
          <Card>
            <h2 className="text-lg font-extrabold">Wallet activity</h2>
            <div className="mt-6 flex h-40 items-end gap-2" aria-label="Wallet activity chart">
              {[38, 58, 44, 72, 52, 88, 64].map((height, i) => <span key={i} className="flex-1 rounded-t-lg bg-gradient-to-t from-brand-600 to-brand-300" style={{ height: `${height}%` }} />)}
            </div>
            <p className="mt-3 text-center text-xs text-ink-500">Recent transaction activity</p>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  )
}

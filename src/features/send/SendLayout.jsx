import { Headphones, Hash, Landmark, Send, ShieldCheck, Wallet, Zap } from 'lucide-react'
import Flag from '../../components/Flag.jsx'
import { HeaderWash, PageHeader, SecureBadge, TrustBar } from '../../components/dashboard/ui.jsx'
import { FrozenBanner } from '../dashboard/DashboardBlocks.jsx'

const TRUST = [
  { icon: Zap, label: 'Instant Transfer' },
  { icon: ShieldCheck, label: 'Bank-Level Security' },
  { icon: Headphones, label: '24/7 Support' },
  { node: <Flag className="h-6 w-9 shrink-0" />, label: 'Trusted by Millions of Nigerians' },
]

// Wallet (Part 8) and Bank (Part 9) are live. USSD has no backend: visible but disabled, never faked.
const METHODS = [
  { id: 'wallet', label: 'Naira Wallet', icon: Wallet },
  { id: 'bank', label: 'Bank Transfer', icon: Landmark },
  { id: 'ussd', label: 'USSD', icon: Hash, soon: true },
]

export function Step({ n, children }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-extrabold text-royal-900">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white" aria-hidden="true">{n}</span>
      {children}
    </h2>
  )
}

export function MethodPicker({ method, onChange }) {
  return (
    <div role="group" aria-label="Transfer method" className="grid grid-cols-3 gap-2.5">
      {METHODS.map(({ id, label, icon: Icon, soon }) => {
        const active = !soon && id === method
        return (
          <button
            key={id}
            type="button"
            disabled={soon}
            aria-pressed={active}
            onClick={() => !soon && onChange(id)}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl px-3 py-3 text-sm font-bold transition sm:flex-row sm:gap-2 ${soon ? 'cursor-not-allowed bg-slate-50 text-ink-400 ring-1 ring-slate-200' : active ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-glow' : 'bg-white text-royal-900 ring-1 ring-slate-200 hover:bg-slate-50'}`}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" /> <span className="truncate">{label}</span>
            {soon && <span className="rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-500">Soon</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Header, frozen banner, main card + side column, and trust bar shared by every send method. */
export default function SendShell({ subtitle, frozen, side, children, extra }) {
  return (
    <div className="relative mx-auto max-w-[1280px] space-y-6">
      <HeaderWash />
      <PageHeader icon={Send} title="Send Money" subtitle={subtitle}>
        <SecureBadge title="100% Secure" note="Your transactions are protected" />
      </PageHeader>
      {frozen && <FrozenBanner />}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
        {children}
        <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-1">
          <div className="md:col-span-2 xl:col-span-1">{side}</div>
        </div>
      </div>
      {extra}
      <TrustBar items={TRUST} />
    </div>
  )
}

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeftRight, ArrowRight, BookOpen, CheckCircle2, ChevronDown, CreditCard, Headphones, KeyRound, Mail, MessageCircle, MessageSquareMore,
  Phone, Search, ShieldCheck, Zap,
} from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, CardTitle } from '../components/dashboard/ui.jsx'

// Sample content: replace with the help-centre / CMS endpoint.
const QUICK = [
  { icon: KeyRound, title: 'Reset Password', note: 'Get back into your account', to: '/dashboard/settings?tab=security', cls: 'from-blue-50 to-blue-100/60 text-blue-600 ring-blue-100' },
  { icon: ShieldCheck, title: 'Verify Account', note: 'Complete verification', to: '/dashboard/profile', cls: 'from-emerald-50 to-brand-100/60 text-brand-600 ring-brand-100' },
  { icon: CreditCard, title: 'Card Issues', note: 'Fix card problems', to: '/dashboard/cards', cls: 'from-violet-50 to-violet-100/60 text-violet-600 ring-violet-100' },
  { icon: ArrowLeftRight, title: 'Transaction Problem', note: 'Check and resolve', to: '/dashboard/transactions', cls: 'from-amber-50 to-orange-100/60 text-orange-500 ring-orange-100' },
]

const FAQS = [
  { q: 'How do I send money?', a: 'Open Send Money from the menu, choose a bank or NairaFlow user, enter the amount and confirm with your transaction PIN.' },
  { q: 'Why is my transaction pending?', a: 'Transfers can stay pending for a few minutes while the receiving bank confirms. If it is still pending after 30 minutes, contact support with the transaction reference.' },
  { q: 'How do I reset my password?', a: 'Go to Settings & Security → Change Password, or use “Forgot password” on the sign-in page and follow the email link.' },
  { q: 'Can I use NairaFlow abroad?', a: 'Yes. Your NairaFlow card works internationally once international payments are switched on in Cards Management.' },
  { q: 'What are the charges for transfers?', a: 'Premium accounts enjoy lower fees. The exact fee is always shown on the confirmation screen before you pay.' },
  { q: 'How do I upgrade to Premium Account?', a: 'Tap Upgrade Now in the sidebar and complete identity verification. Upgrades are usually instant.' },
  { q: 'Why was my card declined?', a: 'Common reasons are insufficient balance, an expired card, a blocked card or an incorrect PIN. Check Cards Management or contact support.' },
]

export default function Help() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    return t ? FAQS.filter((f) => (f.q + f.a).toLowerCase().includes(t)) : FAQS
  }, [q])

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-[1280px] space-y-6">
        {/* Hero */}
        <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-r from-brand-100 via-emerald-50 to-blue-100 p-6 sm:p-8 lg:min-h-[230px]">
          <div className="relative z-10 max-w-xl">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-royal-900 sm:text-4xl">How can we help you today?</h1>
            <p className="mt-2 text-ink-700">Find answers, get support, or contact our team.</p>
            <form role="search" onSubmit={(e) => e.preventDefault()} className="mt-5 flex flex-col gap-3 sm:flex-row">
              <label className="field flex-1 !rounded-full">
                <Search className="h-5 w-5 shrink-0 text-ink-700" />
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search help articles..." aria-label="Search help articles" />
              </label>
              <button type="submit" className="rounded-full bg-royal-900 px-7 py-3 text-sm font-bold text-white transition hover:brightness-125">Search</button>
            </form>
          </div>
          <img src="/img/woman.webp" alt="" className="pointer-events-none absolute bottom-0 right-6 hidden h-[110%] w-auto select-none object-contain object-bottom lg:block" loading="lazy" />
          <span className="absolute right-6 top-5 hidden h-24 w-24 place-items-center rounded-full bg-royal-900 text-center text-white shadow-soft sm:grid">
            <span className="leading-tight"><span className="block text-2xl font-extrabold">24/7</span><span className="text-xs">Support</span></span>
          </span>
        </section>

        <div>
          <h2 className="mb-3 flex items-center gap-2 text-xl font-extrabold text-royal-900"><Zap className="h-5 w-5 fill-royal text-royal" /> Quick Help</h2>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {QUICK.map(({ icon: Icon, title, note, to, cls }) => (
              <li key={title}>
                <Link to={to} className={`group flex items-center gap-4 rounded-3xl bg-gradient-to-br p-4 ring-1 transition hover:-translate-y-0.5 hover:shadow-soft ${cls}`}>
                  <Icon className="h-9 w-9 shrink-0" />
                  <span className="min-w-0 flex-1 leading-tight"><span className="block font-extrabold">{title}</span><span className="text-sm text-ink-700">{note}</span></span>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/80 text-ink transition group-hover:bg-white"><ArrowRight className="h-4 w-4" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <Card>
              <CardTitle icon={BookOpen} action={<button type="button" onClick={() => setQ('')} className="inline-flex items-center gap-1 text-sm font-bold text-royal hover:underline">View All <ArrowRight className="h-4 w-4" /></button>}>Frequently Asked Questions</CardTitle>
              <ul className="mt-3 divide-y divide-slate-100">
                {results.length === 0 && <li className="py-6 text-center text-ink-500">No articles match “{q}”. Try another word or contact support.</li>}
                {results.map(({ q: question, a }) => {
                  const isOpen = open === question
                  return (
                    <li key={question}>
                      <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : question)} className="flex w-full items-center justify-between gap-4 py-3.5 text-left font-semibold transition hover:text-royal">
                        {question}
                        <ChevronDown className={`h-5 w-5 shrink-0 text-royal transition-transform ${isOpen ? 'rotate-180' : '-rotate-90'}`} />
                      </button>
                      {isOpen && <p className="pb-4 text-sm leading-relaxed text-ink-500">{a}</p>}
                    </li>
                  )
                })}
              </ul>
            </Card>

            <section className="flex flex-col gap-4 rounded-3xl bg-brand-50 p-5 ring-1 ring-brand-100 sm:flex-row sm:items-center">
              <CheckCircle2 className="h-14 w-14 shrink-0 fill-brand-500 text-white" />
              <div className="flex-1 leading-tight">
                <p className="text-lg font-extrabold text-royal-900">Need more help?</p>
                <p className="mt-1 text-sm text-ink-500">Our support team is available 24/7 to assist you.</p>
              </div>
              <a href="mailto:support@nairaflow.com" className="inline-flex items-center justify-center gap-2 rounded-full border border-brand-500 bg-white px-5 py-2.5 text-sm font-bold text-brand-700 transition hover:bg-brand-50">Contact Us <ArrowRight className="h-4 w-4" /></a>
            </section>
          </div>

          <div className="space-y-6">
            <Card>
              <CardTitle icon={Headphones}>Contact Support</CardTitle>
              <p className="mt-1 text-sm text-ink-500">Still need help? Our support team is here for you.</p>
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { icon: Mail, title: 'Email Us', note: 'support@nairaflow.com', href: 'mailto:support@nairaflow.com' },
                  { icon: Phone, title: 'Call Us', note: '+234 801 234 5678', href: 'tel:+2348012345678' },
                  { icon: MessageSquareMore, title: 'Live Chat', note: 'Chat with us now', href: '#live-chat' },
                ].map(({ icon: Icon, title, note, href }) => (
                  <li key={title}>
                    <a href={href} className="flex h-full flex-col items-center gap-1 rounded-2xl bg-blue-50/60 px-3 py-4 text-center ring-1 ring-blue-100/70 transition hover:bg-blue-100/60">
                      <Icon className="h-7 w-7 text-royal" />
                      <span className="font-bold text-royal-900">{title}</span>
                      <span className="break-all text-xs text-ink-500">{note}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </Card>

            <section id="live-chat" className="relative isolate scroll-mt-24 overflow-hidden rounded-3xl bg-gradient-to-br from-blue-50 to-violet-100/70 p-6 ring-1 ring-blue-100">
              <h2 className="flex items-center gap-2.5 text-lg font-extrabold text-royal-900"><MessageCircle className="h-6 w-6 fill-royal text-royal" /> Live Chat</h2>
              <p className="mt-1 max-w-xs text-sm text-ink-700">Chat with our support team in real-time.</p>
              <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-sm font-bold"><span className="h-2.5 w-2.5 rounded-full bg-brand-500" /> Online Now</p>
              <div>
                {/* TODO: wire to your chat widget (Intercom, Crisp, etc.) */}
                <button type="button" className="mt-4 inline-flex items-center gap-2 rounded-full bg-royal-900 px-8 py-3 text-sm font-bold text-white transition hover:brightness-125">Start Chat <ArrowRight className="h-4 w-4" /></button>
              </div>
              <Headphones aria-hidden="true" className="pointer-events-none absolute -bottom-4 right-4 hidden h-36 w-36 text-royal/80 sm:block" strokeWidth={1.25} />
            </section>
          </div>
        </div>
      </div>
    </DashboardLayout>
  )
}

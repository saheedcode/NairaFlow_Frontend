import { Link } from 'react-router-dom'
import {
  ArrowRight, Bell, Bookmark, Building2, Check, CheckCircle2, Eye, FileText, Headphones, Landmark, MoreHorizontal,
  Play, PiggyBank, Send, ShieldCheck, Smartphone, Store, Users, Zap, TrendingUp,
} from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import Footer from '../components/Footer.jsx'
import { LogoMark } from '../components/Logo.jsx'

// Marketing claims live here so they are easy to verify/update before launch.
const STATS = [
  { icon: ShieldCheck, value: '99.99%', label: 'Reliability' },
  { icon: Users, value: '10M+', label: 'Happy Users' },
  { icon: Headphones, value: '24/7', label: 'Support' },
]

const SERVICES = [
  { icon: Landmark, title: 'Digital Banking', text: 'Manage your account anytime, anywhere', tint: 'bg-blue-100 text-blue-700' },
  { icon: Zap, title: 'Instant Payments', text: 'Send and receive money in seconds', tint: 'bg-emerald-100 text-emerald-600' },
  { icon: FileText, title: 'Bill Payments', text: 'Pay electricity, airtime and more', tint: 'bg-violet-100 text-violet-600' },
  { icon: Store, title: 'Merchant Services', text: 'Grow your business with ease', tint: 'bg-orange-100 text-orange-500' },
  { icon: PiggyBank, title: 'Smart Savings', text: 'Save towards your goals effortlessly', tint: 'bg-emerald-100 text-emerald-600' },
  { icon: ShieldCheck, title: 'Bank-Level Security', text: 'Your data and money are always safe', tint: 'bg-blue-100 text-blue-700' },
]

const CHECKS = ['Instant Transfers & Payments', 'Virtual Accounts & Cards', 'Business Tools & Invoicing', 'Loan & Credit Access', 'Real-Time Notifications']

function Swoosh() {
  return (
    <svg viewBox="0 0 300 20" className="absolute -bottom-3 left-0 h-4 w-full text-brand-600" preserveAspectRatio="none" aria-hidden="true">
      <path d="M4 14C60 4 150 4 296 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

function PhoneMock() {
  const actions = [
    { icon: Send, label: 'Send Money' },
    { icon: FileText, label: 'Pay Bills' },
    { icon: Bookmark, label: 'Buy Airtime' },
    { icon: MoreHorizontal, label: 'More' },
  ]
  return (
    <div className="relative mx-auto w-[270px] sm:w-[300px] lg:-rotate-[5deg]">
      <div className="rounded-[2.6rem] bg-slate-900 p-[9px] shadow-[0_40px_70px_-25px_rgba(11,20,55,.55)] ring-1 ring-slate-700">
        <div className="relative overflow-hidden rounded-[2rem] bg-white px-4 pb-5 pt-7">
          <span className="absolute left-1/2 top-2 h-4 w-20 -translate-x-1/2 rounded-full bg-slate-900" />
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-sm font-extrabold text-ink-700"><LogoMark className="h-5 w-5" /> NairaFlow</span>
            <Bell className="h-4 w-4 text-ink-700" />
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-royal-900 to-[#12307f] p-4 text-white">
            <p className="text-[11px] text-white/70">Your Balance</p>
            <p className="mt-1 flex items-center justify-between text-2xl font-extrabold">₦245,750.00 <Eye className="h-4 w-4 text-white/70" /></p>
            <span className="mx-auto mt-3 block w-fit rounded-full bg-brand-500 px-5 py-1.5 text-xs font-bold">Fund Wallet</span>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2 text-center">
            {actions.map(({ icon: Icon, label }) => (
              <div key={label}>
                <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-blue-50 text-royal"><Icon className="h-5 w-5" /></span>
                <span className="mt-1.5 block text-[10px] font-medium leading-tight text-ink-700">{label}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between text-xs">
            <span className="font-bold">Recent Transactions</span>
            <span className="font-semibold text-royal">See all →</span>
          </div>
          <div className="mt-2 flex items-center gap-3 rounded-xl border border-slate-100 p-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-50 text-brand-600"><TrendingUp className="h-4 w-4" /></span>
            <span className="flex-1 text-[11px] font-semibold leading-tight">Money Sent to John Doe<span className="block font-normal text-ink-400">Nov 27, 2026 · 09:24 AM</span></span>
            <span className="text-[11px] font-bold text-brand-600">₦10,000</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Home() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f8fbff]">
      <Navbar variant="home" />

      {/* HERO */}
      <section className="hero-bg relative">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-32 pt-10 sm:px-6 lg:grid-cols-2 lg:gap-4 lg:px-8 lg:pb-40 lg:pt-14">
          <div className="relative z-10">
            <h1 className="motion-rise text-[2.9rem] font-extrabold leading-[1.02] tracking-tight sm:text-6xl xl:text-7xl">
              Bank Smarter,<br />
              Pay <span className="relative inline-block text-brand-600">Faster<Swoosh /></span>
            </h1>
            <p className="motion-rise motion-delay-1 mt-8 max-w-md text-lg leading-relaxed text-ink-700">
              Send money, pay bills, grow your business and more with Nigeria's most reliable fintech platform.
            </p>
            <div className="motion-rise motion-delay-2 mt-8 flex flex-wrap items-center gap-5">
              <Link to="/signup" className="btn-primary !px-8 !py-4 text-base">
                Get Started Free <ArrowRight className="h-5 w-5" />
              </Link>
              <button type="button" className="group inline-flex items-center gap-3 text-base font-bold text-ink-700 transition-colors duration-200 hover:text-brand-600">
                <span className="grid h-12 w-12 place-items-center rounded-full border border-ink/30 bg-white transition-transform duration-200 group-hover:scale-105"><Play className="ml-0.5 h-5 w-5 fill-current" /></span>
                Watch Demo
              </button>
            </div>
            <dl className="motion-rise motion-delay-3 mt-10 grid max-w-lg grid-cols-3 divide-x divide-slate-200">
              {STATS.map(({ icon: Icon, value, label }) => (
                <div key={label} className="flex items-center gap-2.5 px-3 first:pl-0 sm:gap-3 sm:px-5">
                  <Icon className="hidden h-8 w-8 shrink-0 text-ink-700 sm:block" />
                  <div>
                    <dt className="whitespace-nowrap text-lg font-extrabold leading-none sm:text-xl">{value}</dt>
                    <dd className="mt-1 whitespace-nowrap text-xs text-ink-500 sm:text-sm">{label}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative mx-auto w-full max-w-[600px] lg:max-w-none">
            <div className="motion-scale-in relative h-[420px] overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-emerald-100 via-brand-200 to-brand-400 shadow-card sm:h-[520px] lg:h-[590px]">
              <div className="absolute -left-20 bottom-[-20%] h-[380px] w-[380px] rounded-full bg-white/30" aria-hidden="true" />
              <div className="absolute -right-24 top-[-10%] h-[340px] w-[340px] rounded-full bg-brand-500/30" aria-hidden="true" />
              <img
                src="/img/woman.webp"
                alt="Smiling woman using the NairaFlow app on her phone"
                className="mask-left-soft absolute bottom-0 right-0 h-[96%] w-auto select-none"
              />
              <p className="absolute bottom-8 left-7 z-10 hidden -rotate-6 font-['Caveat'] text-3xl font-semibold leading-[1.1] text-brand-700 sm:block">
                Your Financial<br />Freedom,<br />Our Priority
              </p>
            </div>
            {/* floating cards */}
            <div className="motion-float absolute -left-2 top-8 w-40 rounded-2xl bg-white p-4 text-center shadow-card sm:-left-6 sm:top-12 sm:w-44 lg:-left-10 lg:top-16">
              <CheckCircle2 className="mx-auto h-9 w-9 fill-brand-500 text-white" />
              <p className="mt-2 text-xs font-semibold">Transfer Successful!</p>
              <p className="text-xl font-extrabold">₦50,000</p>
              <p className="text-[11px] text-ink-500">Today, 10:24 AM</p>
            </div>
            <ul className="motion-float motion-delay-2 absolute -right-2 top-16 hidden w-44 space-y-3 rounded-2xl bg-white p-4 shadow-card sm:block lg:-right-4 lg:top-20">
              {[[Send, 'Send Money'], [FileText, 'Pay Bills'], [Bookmark, 'Buy Airtime'], [MoreHorizontal, 'More Services']].map(([Icon, t]) => (
                <li key={t} className="flex items-center gap-3 text-xs font-bold text-ink-700">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-blue-50 text-royal"><Icon className="h-4 w-4" /></span>{t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* SERVICES STRIP */}
      <section id="services" className="relative z-20 mx-auto -mt-24 max-w-7xl px-4 sm:px-6 lg:-mt-28 lg:px-8">
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 rounded-3xl bg-white p-6 shadow-card sm:grid-cols-3 lg:grid-cols-6 lg:gap-0 lg:divide-x lg:divide-slate-100 lg:p-7">
          {SERVICES.map(({ icon: Icon, title, text, tint }) => (
            <article key={title} className="group flex flex-col items-center px-3 text-center transition-transform duration-300 ease-out hover:-translate-y-1 motion-reduce:transform-none">
              <span className={`grid h-14 w-14 place-items-center rounded-full transition-transform duration-300 group-hover:scale-110 motion-reduce:transform-none ${tint}`}><Icon className="h-7 w-7" /></span>
              <h3 className="mt-3 text-base font-extrabold">{title}</h3>
              <p className="mt-1 text-sm leading-snug text-ink-500">{text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ALL-IN-ONE */}
      <section id="about" className="relative overflow-hidden bg-gradient-to-b from-[#f8fbff] to-emerald-50/60 py-16 lg:py-24">
        <img src="/img/skyline.png" alt="" className="mask-skyline pointer-events-none absolute bottom-0 left-0 hidden w-[520px] select-none opacity-80 md:block" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1fr_1fr] lg:gap-8 lg:px-8">
          <div>
            <h2 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">An All-in-One<br />Fintech Platform</h2>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-ink-700">
              From personal banking to business management, NairaFlow brings everything you need in one secure and easy-to-use platform.
            </p>
            <Link to="/signup" className="btn-primary mt-8 !px-7 !py-3.5">
              Explore All Services <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="motion-rise relative">
            <div className="absolute inset-0 -z-0 mx-auto h-[85%] w-[85%] self-center rounded-full bg-brand-100/70 blur-2xl" aria-hidden="true" />
            <PhoneMock />
          </div>

          <div>
            <ul className="space-y-4">
              {CHECKS.map((c) => (
                <li key={c} className="flex items-center gap-4 text-lg text-ink-700">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-500 text-white"><Check className="h-4 w-4" strokeWidth={3} /></span>
                  {c}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex items-center gap-4 rounded-2xl bg-gradient-to-r from-royal-900 to-[#12307f] p-5 text-white shadow-card">
              <ShieldCheck className="h-12 w-12 shrink-0 fill-brand-500/20 text-brand-400" />
              <div>
                <p className="font-extrabold">CBN Compliant &amp; Secure</p>
                <p className="text-sm text-white/75">Built with your safety in mind.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}

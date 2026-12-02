import { BadgeCheck } from 'lucide-react'
import { formatNaira } from '../../lib/money.js'

/** White rounded card used across dashboard screens. */
export function Card({ className = '', children, ...rest }) {
  return (
    <section className={`min-w-0 rounded-3xl bg-white p-5 shadow-soft ring-1 ring-slate-100/70 sm:p-6 ${className}`} {...rest}>
      {children}
    </section>
  )
}

export function CardTitle({ icon: Icon, children, action, className = '' }) {
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`}>
      <h2 className="flex items-center gap-2.5 text-lg font-extrabold">
        {Icon && <Icon className="h-5 w-5 text-royal" />} {children}
      </h2>
      {action && <span className="shrink-0 whitespace-nowrap">{action}</span>}
    </div>
  )
}

/** Page hero: green icon bubble, title, subtitle and an optional right-hand slot. */
export function PageHeader({ icon: Icon, title, subtitle, children }) {
  return (
    <header className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-600 sm:h-16 sm:w-16">
          <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
        </span>
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-royal-900 sm:text-4xl">{title}</h1>
          <p className="mt-0.5 text-sm text-ink-500 sm:text-base">{subtitle}</p>
        </div>
      </div>
      {children}
    </header>
  )
}

/** Soft green mint wash behind the page header (decorative). */
export function HeaderWash() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-44 overflow-hidden lg:block">
      <div className="absolute -top-24 right-24 h-64 w-[34rem] rounded-full bg-brand-100/70 blur-3xl" />
      <div className="absolute -top-32 right-[-6rem] h-64 w-96 rounded-full bg-brand-200/50 blur-3xl" />
    </div>
  )
}

export function SecureBadge({ title, note }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-soft ring-1 ring-slate-100/70">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-500 text-white">
        <BadgeCheck className="h-6 w-6" />
      </span>
      <span className="leading-tight">
        <span className="block font-extrabold text-brand-600">{title}</span>
        <span className="block text-xs text-ink-500">{note}</span>
      </span>
    </div>
  )
}

/** Bottom strip of trust points. `items` = [{ icon, label }] */
export function TrustBar({ items }) {
  return (
    <ul className="grid grid-cols-1 gap-4 rounded-3xl bg-white p-5 shadow-soft ring-1 ring-slate-100/70 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-slate-200 lg:py-4">
      {items.map(({ icon: Icon, label, node }) => (
        <li key={label} className="flex items-center gap-3 lg:justify-center lg:px-4">
          {node ?? <Icon className="h-7 w-7 shrink-0 text-royal" />}
          <span className="text-sm font-bold text-ink-700">{label}</span>
        </li>
      ))}
    </ul>
  )
}

// StatusPill now lives in components/ui (all six statuses, text + icon). Re-exported so existing imports keep working.
export { default as StatusPill } from '../ui/StatusPill.jsx'

/** Initials avatar in a pastel circle. */
const PASTELS = ['bg-violet-100 text-violet-600', 'bg-blue-100 text-blue-600', 'bg-emerald-100 text-brand-600', 'bg-sky-100 text-sky-600', 'bg-pink-100 text-pink-500']
export function Initials({ text, i = 0, className = 'h-12 w-12 text-base' }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-extrabold ${PASTELS[i % PASTELS.length]} ${className}`}>{text}</span>
  )
}

/** Format INTEGER KOBO as naira. digits=0 hides ".00" but never hides a non-zero kobo part. */
export const naira = (kobo, digits = 0) => {
  const full = formatNaira(kobo)
  return digits === 0 && full.endsWith('.00') ? full.slice(0, -3) : full
}

/**
 * TEMPORARY: sample data in pages not yet rebuilt is written in whole naira. Live pages must pass kobo to naira().
 * Remove this (and its callers) as each page goes live in Parts 6-12.
 */
export const nairaWhole = (n, digits = 0) => naira(Math.round(Number(n) * 100), digits)


/** Accessible on/off switch. */
export function Toggle({ checked, onChange, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:cursor-wait disabled:opacity-60 ${checked ? 'bg-brand-500' : 'bg-slate-300'}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  )
}

/** Pill tabs that scroll sideways on small screens. tabs = [{ id, label, icon? }] */
export function Tabs({ tabs, value, onChange, ariaLabel }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map(({ id, label, icon: Icon }) => {
        const active = id === value
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-bold transition sm:px-5 sm:py-3 ${
              active ? 'bg-royal-900 text-white shadow-soft' : 'bg-white text-ink-700 ring-1 ring-slate-200/70 hover:bg-blue-50'
            }`}
          >
            {Icon && <Icon className={`h-4 w-4 ${active ? '' : 'text-royal'}`} />} {label}
          </button>
        )
      })}
    </div>
  )
}

/** Label / value row. Stacks on mobile, two columns from sm. Wrap rows in <dl className="divide-y divide-slate-100">. */
export function InfoRow({ label, children }) {
  return (
    <div className="grid gap-0.5 py-3 sm:grid-cols-[10rem_1fr] sm:items-center sm:gap-4">
      <dt className="text-sm text-ink-500">{label}</dt>
      <dd className="min-w-0 break-words font-semibold text-ink">{children}</dd>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react'
import Logo from './Logo.jsx'
import Flag from './Flag.jsx'

const NAV = [
  { label: 'Home', to: '/' },
  {
    label: 'Services',
    children: [
      { label: 'Send Money', to: '/#services' },
      { label: 'Pay Bills', to: '/#services' },
      { label: 'Buy Airtime', to: '/#services' },
      { label: 'Virtual Accounts', to: '/#services' },
    ],
  },
  { label: 'About', to: '/#about' },
  {
    label: 'Business',
    children: [
      { label: 'Merchant Services', to: '/#services' },
      { label: 'Invoicing', to: '/#services' },
      { label: 'Staff Access', to: '/#services' },
    ],
  },
  {
    label: 'Help',
    children: [
      { label: 'Help Centre', to: '/#contact' },
      { label: 'Security', to: '/#contact' },
    ],
  },
  { label: 'Contact', to: '/#contact' },
]

function DesktopItem({ item }) {
  const base = 'relative px-1 py-2 text-sm font-medium text-ink-700 transition hover:text-brand-600'
  if (!item.children) {
    const isHome = item.to === '/'
    return isHome ? (
      <NavLink
        to={item.to}
        end
        className={({ isActive }) =>
          `${base} ${isActive ? "text-ink after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:rounded-full after:bg-brand-500 after:content-['']" : ''}`
        }
      >
        {item.label}
      </NavLink>
    ) : (
      <Link to={item.to} className={base}>
        {item.label}
      </Link>
    )
  }
  return (
    <div className="group relative">
      <button type="button" className={`${base} inline-flex items-center gap-1`} aria-haspopup="true">
        {item.label}
        <ChevronDown className="h-4 w-4 transition group-hover:rotate-180 group-focus-within:rotate-180" />
      </button>
      <div className="invisible absolute left-1/2 top-full z-50 w-52 -translate-x-1/2 pt-2 opacity-0 transition duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
        <ul className="rounded-2xl border border-slate-100 bg-white p-2 shadow-card">
          {item.children.map((c) => (
            <li key={c.label}>
              <Link to={c.to} className="block rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-brand-50 hover:text-brand-700">
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function MobileMenu({ open, onClose, variant }) {
  const [expanded, setExpanded] = useState(null)
  // Portal: the header's backdrop-blur would otherwise become the containing block of this fixed layer.
  return createPortal(
    <div className={`fixed inset-0 z-[60] overflow-hidden lg:hidden ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-ink/40 backdrop-blur-sm transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
      />
      <aside
        className={`absolute right-0 top-0 flex h-full w-[86%] max-w-sm flex-col bg-white shadow-card transition-transform duration-300 ${open ? 'translate-x-0' : 'translate-x-full'}`}
        role="dialog"
        aria-label="Menu"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <Logo size="sm" />
          <button onClick={onClose} className="rounded-full p-2 hover:bg-slate-100" aria-label="Close menu">
            <X className="h-6 w-6" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {NAV.map((item) =>
            item.children ? (
              <div key={item.label}>
                <button
                  type="button"
                  onClick={() => setExpanded(expanded === item.label ? null : item.label)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-base font-semibold text-ink-700 hover:bg-slate-50"
                  aria-expanded={expanded === item.label}
                >
                  {item.label}
                  <ChevronDown className={`h-5 w-5 transition ${expanded === item.label ? 'rotate-180' : ''}`} />
                </button>
                {expanded === item.label && (
                  <ul className="mb-2 ml-3 border-l-2 border-brand-100 pl-3">
                    {item.children.map((c) => (
                      <li key={c.label}>
                        <Link to={c.to} className="block rounded-lg px-3 py-2 text-sm text-ink-500 hover:text-brand-600">
                          {c.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <Link key={item.label} to={item.to} className="block rounded-xl px-3 py-3 text-base font-semibold text-ink-700 hover:bg-slate-50">
                {item.label}
              </Link>
            )
          )}
        </nav>
        <div className="space-y-3 border-t border-slate-100 p-5">
          {variant !== 'login' && (
            <Link to="/login" className="btn-outline w-full">
              Log In
            </Link>
          )}
          {variant !== 'signup' && (
            <Link to="/signup" className="btn-primary w-full">
              Get Started <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </aside>
    </div>,
    document.body
  )
}

/** variant: 'home' | 'login' | 'signup' - only changes the right-hand actions. */
export default function Navbar({ variant = 'home' }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <header className="sticky top-0 z-50 border-b border-white/60 bg-white/75 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:h-20 lg:px-8">
        <Logo />

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary">
          {NAV.map((item) => (
            <DesktopItem key={item.label} item={item} />
          ))}
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-700">
            <Flag /> NG <ChevronDown className="h-4 w-4" />
          </button>
          {variant === 'signup' ? (
            <>
              <span className="h-6 w-px bg-slate-200" />
              <span className="text-sm text-ink-700">Already have an account?</span>
              <Link to="/login" className="btn-outline !border-brand-500 !px-5 !py-2.5 !text-brand-600 hover:!bg-brand-50">
                Sign In <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-outline !border-ink !px-5 !py-2.5 !rounded-xl">
                Log In
              </Link>
              <Link to="/signup" className="btn-primary !px-5 !py-2.5 !rounded-xl">
                Get Started <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-xl p-2 text-ink hover:bg-slate-100 lg:hidden"
          aria-label="Open menu"
          aria-expanded={open}
        >
          <Menu className="h-7 w-7" />
        </button>
      </div>
      <MobileMenu open={open} onClose={() => setOpen(false)} variant={variant} />
    </header>
  )
}

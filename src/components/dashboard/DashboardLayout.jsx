import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity, Banknote, Bell, Building2, ChevronDown, CircleHelp, CreditCard, FileText, Flag, Home, Landmark, LogOut, Menu, Scale,
  Percent, Send, Settings, ShieldCheck, Smartphone, Store, UserRound, Users, Wallet, X, ArrowLeftRight,
} from 'lucide-react'
import { LogoMark } from '../Logo.jsx'
import Avatar from '../ui/Avatar.jsx'
import { ConnectivityBanners } from '../shell/Banners.jsx'
import KycTierChip from '../shell/KycTierChip.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useFocusTrap } from '../../hooks/useFocusTrap.js'
import { useKycTier } from '../../hooks/useShellData.js'
import { prefetchPath } from '../../routes/lazyPages.js'
import { WALLET_ROLES, navSectionsForRole } from '../../routes/nav.js'
import { roleLabel } from '../../routes/roles.js'
import { useMockFinance } from '../../context/MockFinanceContext.jsx'

const ICONS = {
  Home, ArrowLeftRight, Send, FileText, Smartphone, Landmark, CreditCard, Building2, Banknote, Bell, UserRound, Settings,
  CircleHelp, Wallet, ShieldCheck, Scale, Users, Activity, Flag, Percent, Store,
}

/**
 * True once a DashboardShell is mounted above. Pages still wrap themselves in <DashboardLayout>; inside the shell
 * route that wrapper becomes a pass-through, so the sidebar/header stay mounted while pages change.
 */
const ShellContext = createContext(false)

function UserMenu() {
  const { user, role, logout } = useAuth()
  const { tier } = useKycTier()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const wrapRef = useRef(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)
  const name = user?.full_name || user?.name || user?.email || 'Account'
  const hasAccountPages = WALLET_ROLES.includes(role)

  useEffect(() => {
    if (!open) return undefined
    menuRef.current?.querySelector('[role="menuitem"]')?.focus()
    const onDoc = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  function onMenuKey(e) {
    const items = [...menuRef.current.querySelectorAll('[role="menuitem"]:not([disabled])')]
    const i = items.indexOf(document.activeElement)
    if (e.key === 'Escape') {
      e.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(i + 1) % items.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(i - 1 + items.length) % items.length]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      items[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      items[items.length - 1]?.focus()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  async function onLogout() {
    if (busy) return
    setBusy(true)
    try {
      await logout()
    } finally {
      navigate('/login', { replace: true })
    }
  }

  const item = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold text-ink-700 hover:bg-slate-50'
  return (
    <div className="relative" ref={wrapRef}>
      <button ref={triggerRef} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} className="flex items-center gap-3 text-left">
        <span className="relative">
          <Avatar name={name} />
          <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-brand-500" />
        </span>
        <span className="hidden leading-tight sm:block">
          <span className="block max-w-[10rem] truncate text-sm font-bold">{name}</span>
          <span className="block text-xs font-semibold text-brand-600">{roleLabel(role)}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 sm:block" aria-hidden="true" />
        <span className="sr-only">Account menu</span>
      </button>
      {open && (
        <div ref={menuRef} role="menu" aria-label="Account" onKeyDown={onMenuKey} className="absolute right-0 top-full z-50 mt-2 w-60 rounded-2xl bg-white p-2 shadow-card ring-1 ring-slate-100">
          <div className="px-3 pb-2 pt-1">
            <p className="truncate text-sm font-bold">{name}</p>
            {user?.email && <p className="truncate text-xs text-ink-500">{user.email}</p>}
            {hasAccountPages && tier !== null && <KycTierChip tier={tier} className="mt-1.5" />}
          </div>
          <div className="border-t border-slate-100 pt-1">
            {hasAccountPages && (
              <>
                <Link role="menuitem" to="/dashboard/profile" className={item} onClick={() => setOpen(false)}><UserRound className="h-4 w-4" aria-hidden="true" /> Profile</Link>
                <Link role="menuitem" to="/dashboard/settings" className={item} onClick={() => setOpen(false)}><Settings className="h-4 w-4" aria-hidden="true" /> Settings &amp; Security</Link>
              </>
            )}
            <button role="menuitem" type="button" onClick={onLogout} disabled={busy} className={`${item} text-red-600 disabled:opacity-60`}><LogOut className="h-4 w-4" aria-hidden="true" /> {busy ? 'Logging out…' : 'Log out'}</button>
          </div>
        </div>
      )}
    </div>
  )
}

function TierCard() {
  const { role } = useAuth()
  const { tier } = useKycTier()
  if (!WALLET_ROLES.includes(role) || tier === null) return null
  return (
    <div className="p-3">
      <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/10" data-testid="tier-card">
        <KycTierChip tier={tier} />
        <p className="mt-2 text-xs text-white/75">Higher verification tiers unlock bigger limits and wallet balances.</p>
      </div>
    </div>
  )
}

function SidebarContent({ onNavigate }) {
  const { role } = useAuth()
  const sections = navSectionsForRole(role)
  const prefetch = (to) => () => prefetchPath(to)

  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-royal-900 to-[#0a1a4f] text-white">
      <div className="px-5 pb-4 pt-6">
        <Link to="/" className="flex items-center gap-2.5" onClick={onNavigate}>
          <LogoMark className="h-10 w-10" />
          <span className="leading-none">
            <span className="block text-xl font-extrabold tracking-tight">NairaFlow</span>
            <span className="mt-1 block text-[11px] font-medium text-white/70">Bank • Pay • Grow</span>
          </span>
        </Link>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Main">
        {sections.map((section) => (
          <div key={section.title || 'primary'} className="space-y-1">
            {section.title && <p className="px-3.5 pb-1 pt-4 text-[11px] font-bold uppercase tracking-wider text-white/50">{section.title}</p>}
            <ul className="space-y-1">
              {section.items.map(({ key, label, icon, to, end, soon }) => {
                const Icon = ICONS[icon] || Home
                return (
                  <li key={key}>
                    <NavLink
                      to={to}
                      end={end}
                      onClick={onNavigate}
                      onMouseEnter={prefetch(to)}
                      onFocus={prefetch(to)}
                      onTouchStart={prefetch(to)}
                      className={({ isActive }) =>
                        `flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                          isActive ? 'bg-gradient-to-r from-brand-500 to-brand-600 shadow-glow' : 'text-white/85 hover:bg-white/10'
                        }`
                      }
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span className="flex-1">{label}</span>
                      {soon && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">Soon</span>}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <TierCard />
    </div>
  )
}

/** Slide-in menu for < lg. Mounted only while open, so its links are never focusable when closed. */
function MobileDrawer({ open, onClose }) {
  const panelRef = useRef(null)
  const [shown, setShown] = useState(false)
  useFocusTrap(panelRef, open, { onEscape: onClose })

  useEffect(() => {
    if (!open) return undefined
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const id = requestAnimationFrame(() => setShown(true))
    return () => {
      cancelAnimationFrame(id)
      setShown(false)
      document.body.style.overflow = prev
    }
  }, [open])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-hidden lg:hidden">
      <div onClick={onClose} aria-hidden="true" className={`absolute inset-0 bg-ink/50 backdrop-blur-sm transition-opacity duration-300 motion-reduce:transition-none ${shown ? 'opacity-100' : 'opacity-0'}`} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Main menu"
        tabIndex={-1}
        className={`absolute inset-y-0 left-0 w-72 max-w-[85%] outline-none transition-transform duration-300 motion-reduce:transition-none ${shown ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <button type="button" onClick={onClose} className="absolute right-3 top-4 z-10 rounded-full p-1.5 text-white/80 hover:bg-white/10" aria-label="Close menu">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <SidebarContent onNavigate={onClose} />
      </div>
    </div>,
    document.body
  )
}

function NotificationBell() {
  const { state } = useMockFinance()
  const unread = state.notifications.filter((n) => !n.read).length
  return (
    <Link
      to="/dashboard/notifications"
      title={`${unread} unread notifications`}
      aria-label={`${unread} unread notifications`}
      className="relative grid h-11 w-11 place-items-center rounded-full bg-slate-50 text-ink-700 hover:bg-brand-50"
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {unread > 0 && <span className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white">{unread > 99 ? '99+' : unread}</span>}
    </Link>
  )
}

/** The signed-in chrome: sidebar, header, banners and <main>. Used by the shell route and by standalone pages. */
export function DashboardShell({ children }) {
  const { role } = useAuth()
  const [open, setOpen] = useState(false)
  const { pathname, hash } = useLocation()
  const hasWallet = WALLET_ROLES.includes(role)
  useEffect(() => setOpen(false), [pathname, hash])

  return (
    <ShellContext.Provider value>
      <div className="min-h-screen bg-[#f5f8fd]">
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">
          <SidebarContent />
        </aside>
        <MobileDrawer open={open} onClose={() => setOpen(false)} />

        <div className="lg:pl-64">
          <div className="sticky top-0 z-30">
            <ConnectivityBanners />
            <header className="flex items-center gap-3 border-b border-slate-100 bg-white/85 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
              <button type="button" onClick={() => setOpen(true)} className="rounded-xl p-2 hover:bg-slate-100 lg:hidden" aria-label="Open menu" aria-haspopup="dialog" aria-expanded={open}>
                <Menu className="h-6 w-6" aria-hidden="true" />
              </button>
              <div className="flex-1" />
              <div className="ml-auto flex items-center gap-3 sm:gap-5">
                {hasWallet && <NotificationBell />}
                <UserMenu />
              </div>
            </header>
          </div>
          <main id="main-content" className="px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </ShellContext.Provider>
  )
}

/** Pages wrap themselves in this. Inside the shell route it renders nothing extra; standalone it builds the shell. */
export default function DashboardLayout({ children }) {
  const inShell = useContext(ShellContext)
  if (inShell) return <>{children}</>
  return <DashboardShell>{children}</DashboardShell>
}

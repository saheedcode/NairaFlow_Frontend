import { Link } from 'react-router-dom'
import { ArrowRight, Clock, LayoutDashboard, Nfc } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { LogoMark } from '../components/Logo.jsx'
import { EmptyState } from '../components/ui/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { ActivityTiles, BalanceTile, FrozenBanner, KycCard, LimitsCard, OverviewCard, QuickActions, RecentTransactions } from '../features/dashboard/DashboardBlocks.jsx'
import { useWalletBlock } from '../features/dashboard/useDashboardData.js'
import MerchantDashboard from '../features/merchant/MerchantDashboard.jsx'
import { roleHome } from '../routes/roles.js'
import { WALLET_ROLES } from '../routes/nav.js'

// Every block owns its own query, loading skeleton, empty state and error-with-Retry, so one failing endpoint
// (say kyc/status/) never blanks the rest of the page. Money actions invalidate these queries (see useDashboardData).
function WalletUnavailable() {
  const { role } = useAuth()
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="sr-only">Dashboard</h1>
      <EmptyState icon={LayoutDashboard} title="This dashboard is for wallet accounts" description="Your account type doesn't have a wallet. Use your own home page instead." action={<Link to={roleHome(role)} className="btn-primary">Go to my home</Link>} />
    </div>
  )
}

function WalletDashboard() {
  const { user } = useAuth()
  const { wallet, error } = useWalletBlock()
  const frozen = Boolean(wallet?.frozen)
  // wallet/ answering 403 or 404 means this role has no wallet: show the role's unavailable state, not a crash of error tiles.
  if (error?.status === 403 || error?.status === 404) return <WalletUnavailable />

  return (
    <div className="mx-auto max-w-[1280px] space-y-6">
      {/* Welcome + business banner */}
      <div className="grid grid-cols-1 items-stretch gap-6 xl:grid-cols-[1fr_1.25fr]">
        <div className="flex flex-col justify-center">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            Welcome back,<br />{user?.full_name || 'there'}! <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-3 text-ink-500">Here's what's happening with your account today.</p>
        </div>
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-100 via-brand-200 to-brand-400 shadow-soft">
          <img src="/img/banner-man.jpg" alt="" className="absolute inset-y-0 right-0 hidden h-full w-auto select-none sm:block [mask-image:linear-gradient(to_right,transparent,#000_30%)]" />
          <div className="relative z-10 max-w-[62%] p-6 sm:p-7 max-sm:max-w-full">
            <h2 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-[1.7rem]">Grow Your Business<br />with NairaFlow</h2>
            <p className="mt-2 text-sm text-ink-700">Accept payments, manage finances and get loans easily.</p>
            <Link to="/dashboard/business" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-royal-900 px-5 py-2.5 text-sm font-bold text-white shadow-soft transition hover:brightness-110">
              Explore Business Tools <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      {frozen && <FrozenBanner status={wallet?.status} />}

      {/* Balance + last-30-days activity */}
      <section aria-label="Account summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BalanceTile />
        <ActivityTiles />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.65fr_1fr]">
        <div className="min-w-0 space-y-6">
          <OverviewCard />
          <RecentTransactions />
        </div>
        <div className="min-w-0 space-y-6">
          <QuickActions frozen={frozen} />
          <LimitsCard />
          <KycCard />
        </div>
      </div>

      {/* Virtual card: not available yet, so it says so */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-royal-900 to-[#0e2a78] p-6 text-white shadow-soft sm:p-8">
        <div className="absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-brand-500/50 blur-2xl" aria-hidden="true" />
        <div className="relative z-10 grid items-center gap-6 sm:grid-cols-[1fr_auto]">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> Coming soon</span>
            <h2 className="mt-3 text-2xl font-extrabold leading-tight sm:text-3xl">A NairaFlow<br />Virtual Card</h2>
            <p className="mt-3 max-w-xs text-sm text-white/80">Shop online, pay globally and manage your spending easily.</p>
            <Link to="/dashboard/cards" className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-brand-500 to-brand-600 px-6 py-3 text-sm font-bold shadow-glow transition hover:brightness-110">
              Learn more <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="relative mx-auto aspect-[1.6] w-56 rotate-[-12deg] rounded-2xl bg-gradient-to-br from-[#12307f] to-[#0a1a4f] p-4 shadow-[0_25px_40px_-15px_rgba(0,0,0,.6)] ring-1 ring-white/20 sm:w-60" aria-hidden="true">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-extrabold"><LogoMark className="h-5 w-5" /> NairaFlow</span>
              <Nfc className="h-5 w-5 rotate-90 text-white/80" />
            </div>
            <span className="mt-3 block h-7 w-9 rounded-md bg-gradient-to-br from-amber-300 to-amber-500" />
            <span className="absolute bottom-3 right-4 text-xl font-black italic tracking-tight">VISA</span>
          </div>
        </div>
      </section>
    </div>
  )
}

export default function Dashboard() {
  const { role } = useAuth()
  return (
    <DashboardLayout>
      {role === 'merchant' ? (
        <MerchantDashboard />
      ) : WALLET_ROLES.includes(role) ? (
        <WalletDashboard />
      ) : (
        <WalletUnavailable />
      )}
    </DashboardLayout>
  )
}

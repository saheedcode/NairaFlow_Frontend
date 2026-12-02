import { useAuth } from '../../context/AuthContext.jsx'
import { BalanceTile, FrozenBanner, KycCard } from '../dashboard/DashboardBlocks.jsx'
import { useWalletBlock } from '../dashboard/useDashboardData.js'
import { BusinessVerification, IncomingFeed, MerchantQuickLinks, StoresTile, TodayTile, VirtualAccountsCard } from './MerchantBlocks.jsx'

/**
 * Merchant home (same URL as the customer dashboard, rendered for the merchant role): balance, today's total,
 * incoming transfers, account numbers and business verification. The backend enforces the role on every request.
 */
export default function MerchantDashboard() {
  const { user } = useAuth()
  const { wallet } = useWalletBlock()
  const frozen = Boolean(wallet?.frozen)

  return (
    <div className="mx-auto max-w-[1280px] space-y-6" data-testid="merchant-dashboard">
      <div>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">Welcome back, {user?.full_name || 'there'}!</h1>
        <p className="mt-2 text-ink-500">Here's what your business received today.</p>
      </div>

      {frozen && <FrozenBanner />}

      <section aria-label="Business summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <BalanceTile />
        <TodayTile />
        <StoresTile />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.65fr_1fr]">
        <div className="min-w-0 space-y-6">
          <IncomingFeed />
        </div>
        <div className="min-w-0 space-y-6">
          <VirtualAccountsCard frozen={frozen} />
          <MerchantQuickLinks frozen={frozen} />
          <BusinessVerification />
          <KycCard />
        </div>
      </div>
    </div>
  )
}

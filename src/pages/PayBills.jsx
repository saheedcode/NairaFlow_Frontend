import { useState } from 'react'
import { CreditCard, FileText, Headphones, LayoutGrid, ShieldCheck, Zap } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, CardTitle, HeaderWash, PageHeader, SecureBadge, TrustBar } from '../components/dashboard/ui.jsx'
import { EmptyState, ErrorState } from '../components/ui/index.js'
import { useWritesDisabled } from '../hooks/useOnlineStatus.js'
import { FrozenBanner } from '../features/dashboard/DashboardBlocks.jsx'
import { useKycBlock, useWalletBlock } from '../features/dashboard/useDashboardData.js'
import BillFlow from '../features/bills/BillFlow.jsx'
import { CategoryTabs, CategoryTabsSkeleton, RecentBillsCard } from '../features/bills/BillBlocks.jsx'
import { useBillCategories, useRecentBills } from '../features/bills/useBillsData.js'

const TRUST = [
  { icon: ShieldCheck, label: '100% Secure & Encrypted' },
  { icon: Zap, label: 'Automatic refund if a payment fails' },
  { icon: Headphones, label: 'Support when you need it' },
]

/**
 * Pay Bills. Categories and providers come from the backend; only categories it enables are listed. The flow itself
 * (validate -> quote -> confirm -> idempotent pay -> polling -> receipt) lives in features/bills/BillFlow.jsx.
 */
export default function PayBills() {
  const catsQ = useBillCategories()
  const recentQ = useRecentBills()
  const { wallet } = useWalletBlock()
  const { kyc } = useKycBlock()
  const offline = useWritesDisabled()
  const frozen = Boolean(wallet?.frozen)
  const [catId, setCatId] = useState('')

  const { categories } = catsQ
  const category = categories.find((c) => c.id === catId && c.supported) || categories.find((c) => c.supported) || null

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[1280px] space-y-6">
        <HeaderWash />
        <PageHeader icon={FileText} title="Pay Bills" subtitle="Pay for your utilities and subscriptions. Failed payments are refunded automatically.">
          <SecureBadge title="Secure & Reliable" note="Your payments are safe with us" />
        </PageHeader>
        {frozen && <FrozenBanner />}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[270px_minmax(0,1fr)] xl:grid-cols-[280px_minmax(0,1fr)_minmax(0,1fr)]">
          {/* Categories */}
          <Card className="!p-4 sm:!p-5">
            <CardTitle icon={LayoutGrid} className="px-1">Bill Categories</CardTitle>
            {catsQ.isLoading ? (
              <CategoryTabsSkeleton />
            ) : catsQ.isError ? (
              <ErrorState error={catsQ.error} title="Couldn't load bill categories" onRetry={() => catsQ.refetch()} retrying={catsQ.isFetching} className="!py-6" />
            ) : categories.length === 0 ? (
              <EmptyState icon={FileText} title="No bill categories yet" description="Bill payments aren't available right now. Please check back soon." className="!py-6" />
            ) : (
              <CategoryTabs categories={categories} value={category?.id} onChange={setCatId} />
            )}
          </Card>

          {/* Payment flow */}
          <Card className="sm:!p-6">
            <CardTitle icon={CreditCard}>{category ? `${category.label} payment` : 'Bill Payment'}</CardTitle>
            {category ? (
              <BillFlow key={category.id} category={category} wallet={wallet} kyc={kyc} frozen={frozen} offline={offline} />
            ) : catsQ.isLoading ? (
              <CategoryTabsSkeleton />
            ) : (
              !catsQ.isError && categories.length > 0 && (
                <EmptyState icon={FileText} title="More bill types are on the way" description="The categories listed here aren't available to pay yet." className="!py-8" />
              )
            )}
          </Card>

          {/* Recent */}
          <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2 lg:col-span-2 xl:col-span-1 xl:grid-cols-1">
            <RecentBillsCard data={recentQ} />
          </div>
        </div>

        <TrustBar items={TRUST} />
      </div>
    </DashboardLayout>
  )
}

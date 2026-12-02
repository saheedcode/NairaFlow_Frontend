import { useState } from 'react'
import { Landmark, ShieldCheck } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { EmptyState } from '../components/ui/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { FrozenBanner } from '../features/dashboard/DashboardBlocks.jsx'
import { useWalletBlock } from '../features/dashboard/useDashboardData.js'
import { CreateAccountModal, FundingAccountCard, FundingHistory, HowItWorks, LimitsCard } from '../features/funding/FundWalletBlocks.jsx'
import { useFundingAccount, useFundingCreditToast, useFundingHistory } from '../features/funding/useFundingData.js'
import { WALLET_ROLES } from '../routes/nav.js'
import { roleHome } from '../routes/roles.js'
import { Link } from 'react-router-dom'

// "Fund Wallet" (route kept at /dashboard/virtual so existing links keep working). Each block owns its own
// loading, empty and error state, so one failing endpoint never blanks the page.
function FundWallet() {
  const { role } = useAuth()
  const isMerchant = role === 'merchant'
  const { wallet } = useWalletBlock()
  const frozen = Boolean(wallet?.frozen)
  const funding = useFundingAccount()
  const [status, setStatus] = useState('')
  const history = useFundingHistory(status)
  const [creating, setCreating] = useState(false)
  useFundingCreditToast(history.items, status === '', history.isSuccess)

  return (
    <div className="relative mx-auto max-w-[1280px] space-y-6">
      <HeaderWash />
      <PageHeader icon={Landmark} title="Fund Wallet" subtitle="Add money by bank transfer. Your wallet is credited automatically.">
        <div className="relative flex min-h-[110px] items-center overflow-hidden rounded-3xl bg-gradient-to-r from-brand-50 to-brand-200/80 px-5 py-4 ring-1 ring-brand-100 sm:min-w-[420px]">
          <ShieldCheck className="h-10 w-10 shrink-0 fill-royal-900/90 text-brand-400" aria-hidden="true" />
          <div className="ml-4 max-w-[52%] leading-tight">
            <p className="font-extrabold">Secure &amp; Reliable</p>
            <p className="mt-0.5 text-sm text-ink-700">A bank account dedicated to your wallet</p>
          </div>
          <img src="/img/woman.webp" alt="" className="pointer-events-none absolute bottom-0 right-2 h-[115%] w-auto select-none object-contain object-bottom" loading="lazy" />
        </div>
      </PageHeader>

      {frozen && <FrozenBanner />}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <FundingAccountCard funding={funding} isMerchant={isMerchant} frozen={frozen} isMock={Boolean(wallet?.isMock)} onCreate={() => setCreating(true)} />
          <FundingHistory history={history} status={status} onStatusChange={setStatus} />
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-1">
          <HowItWorks />
          <LimitsCard />
        </div>
      </div>

      {isMerchant && <CreateAccountModal open={creating} onClose={() => setCreating(false)} />}
    </div>
  )
}

export default function VirtualAccounts() {
  const { role } = useAuth()
  return (
    <DashboardLayout>
      {WALLET_ROLES.includes(role) ? (
        <FundWallet />
      ) : (
        <div className="mx-auto max-w-xl">
          <h1 className="sr-only">Fund Wallet</h1>
          <EmptyState icon={Landmark} title="This page is for wallet accounts" description="Your account type doesn't have a wallet to fund." action={<Link to={roleHome(role)} className="btn-primary">Go to my home</Link>} />
        </div>
      )}
    </DashboardLayout>
  )
}

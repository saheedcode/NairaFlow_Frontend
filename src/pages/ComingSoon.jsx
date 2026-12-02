import { Link } from 'react-router-dom'
import { Banknote, Building2, Clock, CreditCard } from 'lucide-react'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { useAuth } from '../context/AuthContext.jsx'
import { FEATURE_INFO } from '../lib/features.js'
import { roleHome } from '../routes/roles.js'

/**
 * Features that have no backend yet. Each entry is honest about it: nothing here can be clicked into a fake success.
 * Add a feature by adding a key; `<ComingSoon feature="x" />` or `<ComingSoon title="..." description="..." />` also work.
 */
export const COMING_SOON = {
  cards: {
    title: 'Cards',
    icon: CreditCard,
    subtitle: 'Virtual and physical cards.',
    description: 'Ordering, funding, locking and managing cards is not available yet. Nothing on this page can create or change a card.',
  },
  loans: {
    title: 'Loans',
    icon: Banknote,
    subtitle: 'Quick loans and credit.',
    description: 'Loans are not available yet. We will tell you here and by notification when they launch.',
  },
  business: {
    title: 'Business tools',
    icon: Building2,
    subtitle: 'Invoices, payment links, bulk transfers and reports.',
    description: 'These business tools are planned for a later release. Merchant accounts can already receive payments on their dedicated account number.',
  },
}

export default function ComingSoon({ feature, title, description }) {
  const { role } = useAuth()
  const info = FEATURE_INFO[feature]
  const entry = COMING_SOON[feature] || (info ? { title: info.title, description: info.reason } : {})
  const name = title || entry.title || 'This feature'
  const Icon = entry.icon || Clock
  usePageTitle(`${name} (coming soon)`)

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[1280px] space-y-6">
        <HeaderWash />
        <PageHeader icon={Icon} title={name} subtitle={entry.subtitle || 'Not available yet.'} />
        <Card className="mx-auto max-w-xl py-12 text-center" data-testid="coming-soon">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Coming soon
          </span>
          <p className="mx-auto mt-4 max-w-md text-sm text-ink-700">
            {description || entry.description || 'This feature is not available yet.'}
          </p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button type="button" disabled aria-disabled="true" className="btn-primary cursor-not-allowed opacity-60">
              Not available yet
            </button>
            <Link to={roleHome(role)} className="btn-outline">Back to dashboard</Link>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  )
}

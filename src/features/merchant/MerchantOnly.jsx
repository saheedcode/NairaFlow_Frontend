import { Link } from 'react-router-dom'
import { Store } from 'lucide-react'
import { Card } from '../../components/dashboard/ui.jsx'
import { EmptyState } from '../../components/ui/index.js'
import { usePageTitle } from '../../hooks/usePageTitle.js'

/** Shown inside the shell when a signed-in non-merchant opens a merchant route. */
export default function MerchantOnly() {
  usePageTitle('Merchant accounts only')
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="sr-only">Merchant accounts only</h1>
      <Card data-testid="merchant-only">
        <EmptyState
          icon={Store}
          title="This page is for merchant accounts"
          description="Your account type doesn't include store management. If you run a business, create a merchant account to accept payments."
          action={<Link to="/dashboard" className="btn-primary">Back to dashboard</Link>}
        />
      </Card>
    </div>
  )
}

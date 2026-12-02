import { CircleDollarSign, Clock, Landmark, Wallet } from 'lucide-react'
import { Card } from '../../components/dashboard/ui.jsx'
import { Skeleton } from '../../components/ui/index.js'
import { formatNaira } from '../../lib/money.js'

const TILES = [
  { id: 'settled', label: 'Settled', field: 'settledKobo', icon: CircleDollarSign, hint: 'Earnings confirmed as settled' },
  { id: 'available', label: 'Available', field: 'availableKobo', icon: Wallet, hint: 'Available for withdrawal', highlight: true },
  { id: 'pending', label: 'Pending', field: 'pendingKobo', icon: Clock, hint: 'Awaiting settlement' },
  { id: 'withdrawn', label: 'Withdrawn', field: 'withdrawnKobo', icon: Landmark, hint: 'Already paid out' },
  { id: 'in-flight', label: 'In flight', field: 'inFlightKobo', icon: CircleDollarSign, hint: 'Withdrawals being processed' },
]

/** Render only the five values returned by the earnings dashboard. */
export function SummaryTiles({ summary, loading }) {
  return (
    <ul aria-label="Earnings summary" aria-busy={loading || undefined} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {TILES.map(({ id, label, field, icon: Icon, hint, highlight }) => (
        <li key={id}>
          <Card className={`h-full !p-5 ${highlight ? 'ring-2 ring-brand-500/40' : ''}`} data-testid={`tile-${id}`}>
            <div className="flex items-center gap-2 text-sm font-bold text-ink-700">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-brand-600">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>{label}</span>
            </div>
            {loading ? <Skeleton className="mt-4 h-8 w-40" /> : <p className="mt-3 break-words text-2xl font-extrabold tracking-tight text-royal-900 sm:text-3xl">{formatNaira(summary?.[field] ?? null)}</p>}
            <p className="mt-1 text-xs text-ink-500">{hint}</p>
          </Card>
        </li>
      ))}
    </ul>
  )
}

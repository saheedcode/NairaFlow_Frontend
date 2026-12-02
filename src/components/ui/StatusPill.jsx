import { CircleAlert, CircleCheck, CircleDashed, Clock, Loader, RotateCcw, Search, ShieldCheck, TriangleAlert, XCircle } from 'lucide-react'
import { statusLabel } from '../../lib/statuses.js'

const STYLES = {
  initiated: ['bg-slate-100 text-slate-700', CircleDashed],
  pending: ['bg-amber-100 text-amber-800', Clock],
  pending_authorization: ['bg-amber-100 text-amber-800', Clock],
  processing: ['bg-blue-100 text-blue-800', Loader],
  successful: ['bg-brand-100 text-brand-700', CircleCheck],
  failed: ['bg-red-100 text-red-700', CircleAlert],
  reversed: ['bg-violet-100 text-violet-700', RotateCcw],
  settled: ['bg-brand-100 text-brand-700', CircleCheck], // commission settlement (Part 17)
  // Disputes (Part 15)
  logged: ['bg-slate-100 text-slate-700', CircleDashed],
  inquiry: ['bg-blue-100 text-blue-800', Search],
  verified: ['bg-brand-100 text-brand-700', ShieldCheck],
  refunded: ['bg-brand-100 text-brand-700', CircleCheck],
  escalated: ['bg-amber-100 text-amber-800', TriangleAlert],
  rejected: ['bg-red-100 text-red-700', XCircle],
}

/**
 * Status pill. Always shows a TEXT label plus an icon, never colour alone.
 * `<StatusPill />` (no props) keeps the legacy "Successful" look used by pages not yet rebuilt.
 */
export default function StatusPill({ status = 'successful', children, className = '' }) {
  const [tone, Icon] = STYLES[status] || ['bg-slate-100 text-slate-700', CircleDashed]
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold ${tone} ${className}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {children ?? statusLabel(status)}
    </span>
  )
}

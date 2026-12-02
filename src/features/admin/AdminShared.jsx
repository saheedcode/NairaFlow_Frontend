import { RefreshCw, ShieldOff } from 'lucide-react'
import { Button, ErrorState } from '../../components/ui/index.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { isForbidden } from './adapters.js'

/** Shown when the backend answers 403: the account is not allowed to see this. Not retryable, so there is no Retry. */
export function NotAuthorised({ className = '' }) {
  return (
    <div role="alert" data-testid="not-authorised" className={`flex flex-col items-center px-4 py-10 text-center ${className}`}>
      <span className="grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-700">
        <ShieldOff className="h-7 w-7" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-lg font-extrabold text-royal-900">You're not authorised to view this</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-500">Your account doesn't have permission for this admin area. If you think it should, ask a platform administrator to check your role.</p>
    </div>
  )
}

/** Error block for admin data: a 403 becomes "not authorised"; anything else is a normal error with Retry + request id. */
export function AdminErrorState({ error, title, onRetry, retrying }) {
  if (isForbidden(error)) return <NotAuthorised />
  return <ErrorState error={error} title={title} onRetry={onRetry} retrying={retrying} />
}

/** "Last updated Nov 28, 2026 • 2:45 PM" + a Refresh button. `at` is the backend's timestamp, else the time we fetched. */
export function RefreshBar({ at, onRefresh, fetching, label = 'Refresh' }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {at ? <p role="status" className="text-xs font-medium text-ink-500">Last updated {formatLagosDateTime(at)}</p> : null}
      <Button variant="outline" onClick={onRefresh} loading={fetching} className="!rounded-xl !border-slate-200 !bg-white !py-2.5 shadow-sm">
        {!fetching && <RefreshCw className="h-4 w-4" aria-hidden="true" />} {label}
      </Button>
    </div>
  )
}

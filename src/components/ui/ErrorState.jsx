import { ShieldAlert, TriangleAlert } from 'lucide-react'
import Button from './Button.jsx'
import { getErrorMessage } from '../../lib/errorMessages.js'

/** Error block with Retry. Shows the request id (for support) unless the message already contains it. */
export default function ErrorState({ error, title = 'Something went wrong', onRetry, retrying = false, className = '' }) {
  // 403 is a final answer ("your role cannot do this"), not a glitch: say so calmly and offer no Retry (retrying cannot help).
  if (error?.status === 403) {
    return (
      <div role="alert" data-testid="forbidden-state" className={`flex flex-col items-center px-4 py-10 text-center ${className}`}>
        <span className="grid h-14 w-14 place-items-center rounded-full bg-red-50 text-red-600">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </span>
        <h3 className="mt-4 text-lg font-extrabold text-royal-900">You don't have access to this</h3>
        <p className="mt-1 max-w-sm text-sm text-ink-500">Your account doesn't have permission to view this. If you think this is a mistake, contact support.</p>
      </div>
    )
  }
  const message = error ? getErrorMessage(error) : 'Please try again.'
  const showRef = error?.requestId && !message.includes(error.requestId)
  return (
    <div role="alert" className={`flex flex-col items-center px-4 py-10 text-center ${className}`}>
      <span className="grid h-14 w-14 place-items-center rounded-full bg-red-50 text-red-600">
        <TriangleAlert className="h-7 w-7" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-lg font-extrabold text-royal-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-500">{message}</p>
      {showRef && <p className="mt-1 text-xs text-ink-400">Ref: {error.requestId}</p>}
      {onRetry && <Button className="mt-5" variant="outline" onClick={onRetry} loading={retrying}>Retry</Button>}
    </div>
  )
}

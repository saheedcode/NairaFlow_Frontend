import { LogoMark } from '../Logo.jsx'
import Button from '../ui/Button.jsx'

/** Full-screen loader used while the silent refresh runs (prevents a flash of logged-out UI). */
export default function AuthSplash({ error, onRetry }) {
  return (
    <div className="grid min-h-screen place-items-center bg-[#f5f8fd] px-4">
      <div className="flex flex-col items-center text-center" role="status" aria-live="polite">
        <LogoMark className="h-14 w-14" />
        {error ? (
          <>
            <p className="mt-5 max-w-xs text-sm font-semibold text-ink-700">{error.message}</p>
            <Button className="mt-4" onClick={onRetry}>Try again</Button>
          </>
        ) : (
          <>
            <span className="mt-5 h-6 w-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-ink-500">Loading your account…</p>
          </>
        )}
      </div>
    </div>
  )
}

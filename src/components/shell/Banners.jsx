import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ServerCrash, WifiOff } from 'lucide-react'
import { useToast } from '../ui/Toast.jsx'
import { useOnlineStatus } from '../../hooks/useOnlineStatus.js'
import { useServiceUnavailable } from '../../hooks/useServiceStatus.js'
import { checkHealth } from '../../lib/api/health.js'

const TONES = {
  amber: 'bg-amber-50 text-amber-900 border-amber-200',
  red: 'bg-red-50 text-red-900 border-red-200',
}

function Banner({ tone, icon: Icon, testId, children, action }) {
  return (
    <div data-testid={testId} className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-sm sm:px-6 lg:px-8 ${TONES[tone]}`}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 font-semibold">{children}</p>
      {action}
    </div>
  )
}

/** Announce a state change to screen readers once per change (not on first render, and not twice under StrictMode). */
function useAnnounceChange(active, onMessage, offMessage) {
  const { announce } = useToast()
  const prev = useRef(false)
  useEffect(() => {
    if (active === prev.current) return
    prev.current = active
    announce(active ? onMessage : offMessage)
  }, [active]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Browser reports no network. Reads stay available from cache; writes are refused (the API client enforces this too). */
export function OfflineBanner() {
  const online = useOnlineStatus()
  useAnnounceChange(!online, "You're offline. Saved data is read-only and actions are disabled.", 'Back online.')
  if (online) return null
  return (
    <Banner tone="amber" icon={WifiOff} testId="offline-banner">
      You're offline. You can still view saved information, but sending money and other actions are disabled until you reconnect.
    </Banner>
  )
}

/** Backend answered 503. Clears itself on the next successful response; "Retry now" refetches what is on screen. */
export function MaintenanceBanner() {
  const down = useServiceUnavailable()
  const qc = useQueryClient()
  const { announce } = useToast()
  const [checking, setChecking] = useState(false)
  // Probe /readyz/ first (outside /api/v1); refetch what is on screen only when the server says it is ready.
  const retry = async () => {
    setChecking(true)
    const { ok } = await checkHealth('readyz')
    setChecking(false)
    if (ok) qc.refetchQueries({ type: 'active' })
    else announce('NairaFlow is still unavailable. Please try again shortly.')
  }
  useAnnounceChange(down, 'NairaFlow is temporarily unavailable. We will keep retrying.', 'NairaFlow is available again.')
  if (!down) return null
  return (
    <Banner
      tone="red"
      icon={ServerCrash}
      testId="maintenance-banner"
      action={
        <button type="button" onClick={retry} disabled={checking} className="rounded-lg bg-white/70 px-3 py-1 text-xs font-bold hover:bg-white disabled:opacity-60">
          {checking ? 'Checking…' : 'Retry now'}
        </button>
      }
    >
      NairaFlow is temporarily unavailable (maintenance or a provider outage). Some things may not load. Your money is safe, and anything pending will complete automatically.
    </Banner>
  )
}

/** Offline and maintenance banners: shown on public pages and inside the signed-in shell. */
export function ConnectivityBanners() {
  return (
    <>
      <OfflineBanner />
      <MaintenanceBanner />
    </>
  )
}

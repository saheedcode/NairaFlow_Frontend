import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { env } from '../../lib/env.js'
import { loadGoogleIdentity } from '../../lib/google.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useCountdown } from '../../hooks/useCountdown.js'
import { Divider } from '../AuthBits.jsx'

const FAILED = 'Google sign-in failed. Please try again.'

/**
 * Turn a failed auth/google/ call into what the user sees.
 *  409 -> the email is linked to a different Google account (offer password sign-in)
 *  400/401 -> generic failure (never explain why Google's token was rejected)
 *  429 -> wait message (the countdown is driven by Retry-After)
 *  anything else -> the already-safe ApiError message (offline, timeout, 5xx)
 */
function describeFailure(err) {
  if (err?.status === 409) return { kind: 'conflict', text: 'This email is already linked to a different Google account.' }
  if (err?.status === 400 || err?.status === 401) return { kind: 'failed', text: FAILED }
  if (err?.status === 429) return { kind: 'rate', text: 'Too many Google sign-in attempts.' }
  return { kind: 'failed', text: err?.message || FAILED }
}

/**
 * "Continue with Google" via Google Identity Services.
 * - Hidden entirely when VITE_GOOGLE_CLIENT_ID is not set. Only the public client id is used; there is no client secret.
 * - Sends the ID token to auth/google/ (through AuthContext); the page decides where to go via onDone. New Google users
 *   are customers, so there is no role picker.
 * - Shows its own errors (409, 400/401, 429, offline). Dismissing/closing the Google popup fires nothing, so the form
 *   simply stays idle. A blocked script, a script that never loads, or a GIS setup error shows a visible fallback.
 * - Neither the Google credential nor the app tokens are ever logged.
 * @param {{ onDone: (r: { user: object, created: boolean }) => void, withDivider?: boolean }} props
 */
export default function GoogleAuth({ onDone, withDivider = true }) {
  const clientId = env.googleClientId
  const { loginWithGoogle } = useAuth()
  const holder = useRef(null)
  const [state, setState] = useState('loading') // loading | ready | blocked | working
  const [failure, setFailure] = useState(null) // { kind, text } | null
  const lock = useCountdown(0)
  const lockRef = useRef(lock)
  const cb = useRef(onDone)
  useEffect(() => {
    cb.current = onDone
    lockRef.current = lock
  })

  useEffect(() => {
    if (!clientId) return undefined
    let alive = true
    loadGoogleIdentity()
      .then((gid) => {
        if (!alive || !holder.current) return
        gid.initialize({
          client_id: clientId,
          callback: async ({ credential } = {}) => {
            if (!credential || lockRef.current.active) return
            setFailure(null)
            setState('working')
            try {
              cb.current(await loginWithGoogle(credential))
            } catch (err) {
              if (!alive) return
              const f = describeFailure(err)
              if (f.kind === 'rate') lockRef.current.start(err.retryAfter || 0)
              setFailure(f)
            } finally {
              if (alive) setState('ready')
            }
          },
          cancel_on_tap_outside: true,
        })
        gid.renderButton(holder.current, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', width: holder.current.clientWidth || 320 })
        setState('ready')
      })
      .catch(() => alive && setState('blocked')) // script blocked/offline/too slow, or GIS threw while setting up
    return () => {
      alive = false
    }
  }, [clientId, loginWithGoogle])

  if (!clientId) return null
  const busy = state === 'working' || lock.active
  return (
    <div>
      {withDivider && <div className="my-5"><Divider /></div>}
      <div className={busy ? 'pointer-events-none opacity-60' : ''} aria-busy={state === 'working' || undefined}>
        <div ref={holder} className="flex min-h-[44px] justify-center" data-testid="google-button" />
      </div>
      <div aria-live="polite">
        {state === 'working' && <p className="mt-2 text-center text-xs text-ink-500">Signing you in with Google…</p>}
        {state === 'blocked' && (
          <p className="mt-2 text-center text-xs text-ink-500">
            Google sign-in could not load (check your connection, ad blocker or pop-up settings). You can still use your email and password.
          </p>
        )}
      </div>
      {failure && (
        <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-center text-sm font-medium text-red-700" role="alert" data-testid="google-error">
          {failure.text}
          {failure.kind === 'conflict' && (
            <>
              {' '}
              <Link to="/login" onClick={() => setFailure(null)} className="font-bold underline">Sign in with your password</Link>
            </>
          )}
          {failure.kind === 'rate' && (lock.active ? ` Try again in ${lock.remaining}s.` : ' Please try again.')}
        </p>
      )}
    </div>
  )
}

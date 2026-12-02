import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound, MailCheck } from 'lucide-react'
import AuthShell from '../components/auth/AuthShell.jsx'
import Button from '../components/ui/Button.jsx'
import { Input } from '../components/ui/Field.jsx'
import { forgotPassword } from '../lib/api/auth.js'
import { useCountdown } from '../hooks/useCountdown.js'

/** Seconds before the same form can be used again after a request (the backend also throttles to 5/hour). */
export const RESEND_COOLDOWN_SECONDS = 60

const EMAIL_SHAPE = /^\S+@\S+\.\S+$/

/** Network problems (no response at all). These are the ONLY failures other than a 429 that the page admits to. */
const isNetworkFailure = (err) => err?.isUnknownOutcome || err?.status === 0 || err?.status === 502 || err?.status === 504 || err?.code === 'network_error' || err?.code === 'timeout'
const isRateLimited = (err) => err?.status === 429 || err?.code === 'rate_limited'

/**
 * Forgot password: POST auth/password-reset/ { email }.
 *
 * The backend answers 202 whether or not an account exists, and this page must never reveal it either. So the same
 * confirmation is shown on 202 AND on any other response that is not a network failure or a 429 (a 404, a 400 about the
 * email, a 500 ...): the page never says "no such account". Errors are shown only for a malformed email typed here, a
 * network failure, and rate limiting (with a countdown from Retry-After).
 */
export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const cooldown = useCountdown(0)
  const sending = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  async function onSubmit(e) {
    e?.preventDefault?.()
    if (sending.current || cooldown.active) return
    const value = email.trim().toLowerCase()
    if (!value) return setError('Enter the email address you signed up with')
    if (!EMAIL_SHAPE.test(value)) return setError('Enter a valid email address, for example name@example.com')
    sending.current = true
    setBusy(true)
    setError('')
    try {
      await forgotPassword(value)
      if (!alive.current) return
      setSent(true)
      cooldown.start(RESEND_COOLDOWN_SECONDS)
    } catch (err) {
      if (!alive.current) return
      if (isRateLimited(err)) {
        cooldown.start(err.retryAfter ?? RESEND_COOLDOWN_SECONDS)
        setError('Too many reset requests. Please wait a little before trying again.')
      } else if (isNetworkFailure(err)) {
        setError('We couldn’t reach NairaFlow or the request timed out. Check your connection and try again.')
      } else if (err?.status >= 500) {
        setError('NairaFlow is temporarily unavailable. Please try again in a few minutes.')
      } else {
        // 400/404: indistinguishable from success on purpose, so a response can never reveal an account.
        setSent(true)
        cooldown.start(RESEND_COOLDOWN_SECONDS)
      }
    } finally {
      sending.current = false
      if (alive.current) setBusy(false)
    }
  }

  if (sent) {
    return (
      <AuthShell title="Check your email" subtitle="If an account exists for that email, we've sent a reset link." icon={MailCheck}>
        <div className="flex flex-col items-center gap-3">
          <p role="status" className="sr-only">Reset link request sent.</p>
          <p className="text-center text-sm text-ink-700">The link works for one hour and can be used once. Check your spam folder if you don't see it.</p>
          <Button variant="outline" onClick={onSubmit} loading={busy} disabled={cooldown.active}>
            {cooldown.active ? `Send again in ${cooldown.remaining}s` : 'Send again'}
          </Button>
          {error && <p role="alert" className="min-h-[1.25rem] text-center text-sm font-medium text-red-600">{error}</p>}
          <Link to="/login" className="text-sm font-bold text-brand-600 hover:underline">Back to sign in</Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Forgot your password?" subtitle="Enter your email and we'll send you a link to reset it." icon={KeyRound}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input label="Email address" name="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setError('') }} error={error} />
        <Button type="submit" loading={busy} disabled={cooldown.active} className="w-full">
          {cooldown.active ? `Try again in ${cooldown.remaining}s` : 'Send reset link'}
        </Button>
        <p className="text-center text-sm text-ink-700">Remembered it? <Link to="/login" className="font-bold text-brand-600 hover:underline">Sign in</Link></p>
      </form>
    </AuthShell>
  )
}

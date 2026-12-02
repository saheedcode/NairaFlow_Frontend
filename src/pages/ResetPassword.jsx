import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CircleAlert, Lock } from 'lucide-react'
import AuthShell from '../components/auth/AuthShell.jsx'
import PasswordStrength from '../components/auth/PasswordStrength.jsx'
import Button from '../components/ui/Button.jsx'
import { Input } from '../components/ui/Field.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { resetPassword } from '../lib/api/auth.js'
import { mapAuthError } from '../lib/authErrors.js'
import { validatePassword } from '../lib/password.js'

/** /reset-password?uid=...&token=...  (the link in the reset email). */
const readCreds = (params) => {
  const uid = (params.get('uid') || '').trim()
  const token = (params.get('token') || '').trim()
  return uid && token ? { uid, token } : null // both are required: never call the API with half a link
}
const hasLinkParams = (params) => params.has('uid') || params.has('token')

/** Backends phrase an unusable link as a detail message; field errors on token/uid are handled separately. */
const LINK_PROBLEM = /(invalid|expired|used).*(link|token)|(link|token).*(invalid|expired|used)/i

/**
 * Reset password. The uid and token are read once into memory and removed from the address bar straight away (the router's
 * replace navigation, so they never sit in history), and are never logged or rendered. On success the WHOLE client session
 * is cleared and the user is sent to /login: the reset never signs anybody in. A signed-in user (the link may be for
 * another account) is signed out.
 */
export default function ResetPassword() {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { status, completePasswordReset } = useAuth()
  const [creds, setCreds] = useState(() => readCreds(params))
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [badLink, setBadLink] = useState(false)
  const sending = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // A link was opened (first load or a newer link in the same tab): keep what it carries in memory only, drop it from the URL.
  useEffect(() => {
    if (!hasLinkParams(params)) return
    setCreds(readCreds(params))
    setBadLink(false)
    setErrors({})
    navigate(pathname, { replace: true })
  }, [params, pathname, navigate])

  if (!creds || badLink) {
    return (
      <AuthShell title="This reset link is invalid or expired" subtitle="Reset links work once and expire after an hour. Request a new one and try again." icon={CircleAlert}>
        <div className="flex justify-center"><Link to="/forgot-password" className="btn-primary">Request a new link</Link></div>
      </AuthShell>
    )
  }

  async function onSubmit(e) {
    e.preventDefault()
    if (busy || sending.current) return
    const found = {}
    const pw = validatePassword(form.password)
    if (pw) found.password = pw
    if (!form.confirm) found.confirm = 'Confirm your new password'
    else if (form.confirm !== form.password) found.confirm = 'Passwords do not match'
    setErrors(found)
    if (Object.keys(found).length) return

    sending.current = true
    setBusy(true)
    let resetData = null
    try {
      resetData = await resetPassword({ uid: creds.uid, token: creds.token, password: form.password, password_confirm: form.confirm })
    } catch (err) {
      if (alive.current) handleError(err)
    }
    if (!resetData) {
      sending.current = false
      if (alive.current) setBusy(false)
      return
    }
    setForm({ password: '', confirm: '' })
    try {
      const signedInUser = await completePasswordReset(resetData)
      const role = signedInUser?.role
      navigate(role === 'admin' ? '/admin' : '/dashboard', { replace: true })
    } catch {
      setErrors({ form: 'Your password was updated, but we could not restore the signed-in account. Please sign in.' })
      navigate('/login', { replace: true })
    }
  }

  function handleError(err) {
    if (
      err?.isUnknownOutcome ||
      err?.status === 0 ||
      err?.status === 502 ||
      err?.status === 504 ||
      err?.code === 'network_error' ||
      err?.code === 'timeout'
    ) {
      setErrors({ form: 'We couldn’t reach NairaFlow or the request timed out. Check your connection and try again.' })
      return
    }
    const mapped = mapAuthError(err, ['password', 'confirm', 'token', 'uid'])
    const { token, uid, ...shown } = mapped.fields
    const linkRejected =
      err.code === 'token_expired' ||
      err.code === 'invalid_token' ||
      Boolean(token || uid) ||
      (err.status === 400 && !shown.password && !shown.confirm && LINK_PROBLEM.test(err.serverMessage || ''))
    if (linkRejected) {
      setForm({ password: '', confirm: '' })
      setBadLink(true)
      return
    }
    setErrors({ ...shown, form: mapped.form })
  }

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setErrors((er) => (er[k] || er.form ? { ...er, [k]: undefined, form: undefined } : er))
  }

  return (
    <AuthShell title="Set a new password" subtitle="Choose a strong password you don't use anywhere else." icon={Lock}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate aria-busy={busy || undefined}>
        {status === 'authenticated' && (
          <p role="note" data-testid="signed-in-note" className="rounded-xl bg-slate-50 px-4 py-3 text-sm font-medium text-ink-700">
            You're signed in right now. Your password will be updated and this account will remain signed in.
          </p>
        )}
        <div>
          <Input label="New password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} hint="At least 8 characters, with letters and numbers." disabled={busy} />
          <PasswordStrength password={form.password} />
        </div>
        <Input label="Confirm new password" name="password_confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} disabled={busy} />
        {errors.form && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">{errors.form}</p>}
        <Button type="submit" loading={busy} loadingText="Updating…" className="w-full">Update password</Button>
        <p className="text-center text-sm text-ink-700"><Link to="/login" className="font-bold text-brand-600 hover:underline">Back to sign in</Link></p>
      </form>
    </AuthShell>
  )
}

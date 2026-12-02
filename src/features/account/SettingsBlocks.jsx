import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, BellRing, EyeOff, Grid3x3, Headphones, Laptop, Lock, LockKeyhole, LogOut, Mail, Pencil, ShieldCheck, Smartphone, UserRound, Zap, Lightbulb } from 'lucide-react'
import { Card, CardTitle, InfoRow, Toggle } from '../../components/dashboard/ui.jsx'
import { Button, ConfirmDialog, ErrorState, Input, Skeleton, useToast } from '../../components/ui/index.js'
import PasswordStrength from '../../components/auth/PasswordStrength.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { mapAuthError } from '../../lib/authErrors.js'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { validatePassword } from '../../lib/password.js'
import { useBalanceHidden } from '../dashboard/useDashboardData.js'
import { PIN_LENGTH, digitsOnly, isWeakPin, memberSince, pinError, preferenceItems } from './adapters.js'
import { usePin, usePreferences, useProfile, useSessions } from './useAccountData.js'
import { changePassword } from '../../lib/api/auth.js'

const Row = ({ icon: Icon, title, note, children, tint = 'text-royal' }) => (
  <li className="flex items-center gap-3 py-3">
    <span className={`grid h-10 w-10 shrink-0 place-items-center ${tint}`}><Icon className="h-6 w-6" aria-hidden="true" /></span>
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block font-bold">{title}</span>
      {note && <span className="text-sm text-ink-500">{note}</span>}
    </span>
    {children}
  </li>
)

const FormError = ({ children }) => (children ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{children}</p> : null)

// ---------- account ----------
export function AccountCard() {
  const profile = useProfile()
  return (
    <Card>
      <CardTitle icon={UserRound} action={<Link to="/dashboard/profile" className="inline-flex items-center gap-2 rounded-full border border-royal/30 px-4 py-1.5 text-sm font-bold text-royal hover:bg-blue-50"><Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit Profile</Link>}>Account Settings</CardTitle>
      <p className="mt-1 text-sm text-ink-500">Your account details. Edit them on your profile.</p>
      <dl className="mt-2 divide-y divide-slate-100">
        <InfoRow label="Full Name">{profile.name || '—'}</InfoRow>
        <InfoRow label="Email Address">{profile.email || '—'}</InfoRow>
        <InfoRow label="Phone Number">{profile.phone || '—'}</InfoRow>
        {profile.createdAt && <InfoRow label="Member Since">{memberSince(profile.createdAt)}</InfoRow>}
      </dl>
    </Card>
  )
}

/** Only actions that really work: support and log out. (Deactivate/delete/export have no backend and are not shown.) */
export function AccountActionsCard() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const onLogout = async () => {
    if (busy) return
    setBusy(true)
    try {
      await logout()
    } finally {
      navigate('/login', { replace: true })
    }
  }
  const cls = 'flex flex-col items-center gap-2 rounded-2xl px-2 py-4 text-center text-sm font-bold transition hover:brightness-95'
  return (
    <Card>
      <CardTitle icon={Zap}>Account Actions</CardTitle>
      <p className="mt-1 text-sm text-ink-500">Quick actions for your account.</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link to="/dashboard/help" className={`${cls} bg-violet-50 text-violet-600`}><Headphones className="h-6 w-6" aria-hidden="true" />Contact Support</Link>
        <button type="button" onClick={onLogout} disabled={busy} className={`${cls} bg-slate-100 text-ink-700 disabled:opacity-60`}><LogOut className="h-6 w-6" aria-hidden="true" />{busy ? 'Logging out…' : 'Log Out'}</button>
      </div>
    </Card>
  )
}

// ---------- change password ----------
const WRONG_CURRENT = new Set(['invalid_credentials', 'wrong_password', 'invalid_password'])
const EMPTY_PW = { current_password: '', password: '', confirm: '' }

export function ChangePasswordCard() {
  const toast = useToast()
  const [values, setValues] = useState(EMPTY_PW)
  const [errors, setErrors] = useState({})
  const [form, setForm] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => () => setValues(EMPTY_PW), []) // passwords never outlive this screen
  const set = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: e.target.value }))
    setErrors((er) => ({ ...er, [key]: undefined }))
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (busy) return
    setForm('')
    const next = {}
    if (!values.current_password) next.current_password = 'Enter your current password'
    const pwErr = validatePassword(values.password)
    if (pwErr) next.password = pwErr
    else if (values.password === values.current_password) next.password = 'Choose a password different from your current one'
    if (!values.confirm) next.confirm = 'Confirm your new password'
    else if (values.confirm !== values.password) next.confirm = "Passwords don't match"
    setErrors(next)
    if (Object.keys(next).length) return
    setBusy(true)
    try {
      await changePassword({ current_password: values.current_password, new_password: values.password })
      setValues(EMPTY_PW)
      toast.success('Password changed.')
    } catch (err) {
      if (WRONG_CURRENT.has(err?.code)) return setErrors({ current_password: 'Your current password is incorrect.' })
      const mapped = mapAuthError(err, ['current_password', 'password'])
      setErrors(mapped.fields)
      setForm(mapped.form)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardTitle icon={LockKeyhole}>Change Password</CardTitle>
      <p className="mt-1 text-sm text-ink-500">Use a strong password you don't use anywhere else.</p>
      <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4" aria-label="Change password">
        <Input label="Current password" type="password" required autoComplete="current-password" value={values.current_password} onChange={set('current_password')} error={errors.current_password} />
        <div>
          <Input label="New password" type="password" required autoComplete="new-password" value={values.password} onChange={set('password')} error={errors.password} hint="At least 8 characters with letters and numbers." />
          <PasswordStrength password={values.password} />
        </div>
        <Input label="Confirm new password" type="password" required autoComplete="new-password" value={values.confirm} onChange={set('confirm')} error={errors.confirm} />
        <FormError>{form}</FormError>
        <Button type="submit" loading={busy} loadingText="Updating…">Update password</Button>
      </form>
    </Card>
  )
}

// ---------- transaction PIN (only when the backend has it) ----------
const EMPTY_PIN = { current_pin: '', pin: '', confirm: '' }

export function PinCard() {
  const toast = useToast()
  const { supported, hasPin, save, isLoading } = usePin()
  const [values, setValues] = useState(EMPTY_PIN)
  const [errors, setErrors] = useState({})
  const [form, setForm] = useState('')
  useEffect(() => () => setValues(EMPTY_PIN), [])
  if (isLoading || !supported) return null // unsupported (or not loaded yet): the card is simply not shown

  const set = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: digitsOnly(e.target.value) }))
    setErrors((er) => ({ ...er, [key]: undefined }))
  }
  const onSubmit = async (e) => {
    e.preventDefault()
    if (save.isPending) return
    setForm('')
    const next = {}
    if (hasPin && pinError(values.current_pin)) next.current_pin = pinError(values.current_pin)
    if (pinError(values.pin)) next.pin = pinError(values.pin)
    else if (isWeakPin(values.pin)) next.pin = 'Choose a PIN that is harder to guess'
    if (!next.pin && values.confirm !== values.pin) next.confirm = "PINs don't match"
    setErrors(next)
    if (Object.keys(next).length) return
    try {
      await save.mutateAsync({ pin: values.pin, ...(hasPin ? { current_pin: values.current_pin } : {}) })
      setValues(EMPTY_PIN)
      toast.success(hasPin ? 'Transaction PIN changed.' : 'Transaction PIN set.')
    } catch (err) {
      const mapped = mapAuthError(err, ['current_pin', 'pin'])
      setErrors(mapped.fields)
      setForm(mapped.form)
    }
  }
  const pinProps = { type: 'password', inputMode: 'numeric', autoComplete: 'off', maxLength: PIN_LENGTH, required: true }
  return (
    <Card>
      <CardTitle icon={Grid3x3}>Transaction PIN</CardTitle>
      <p className="mt-1 text-sm text-ink-500">{hasPin ? 'Change the PIN that authorises your transactions.' : 'Set a PIN to authorise your transactions.'}</p>
      <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4" aria-label={hasPin ? 'Change transaction PIN' : 'Set transaction PIN'}>
        {hasPin && <Input label="Current PIN" {...pinProps} value={values.current_pin} onChange={set('current_pin')} error={errors.current_pin} />}
        <Input label={hasPin ? 'New PIN' : 'PIN'} {...pinProps} value={values.pin} onChange={set('pin')} error={errors.pin} hint={`${PIN_LENGTH} digits`} />
        <Input label="Confirm PIN" {...pinProps} value={values.confirm} onChange={set('confirm')} error={errors.confirm} />
        <FormError>{form}</FormError>
        <Button type="submit" loading={save.isPending} loadingText="Saving…">{hasPin ? 'Change PIN' : 'Set PIN'}</Button>
      </form>
    </Card>
  )
}

// ---------- security tips ----------
const TIPS = [
  'Never share your password, PIN or one-time codes with anyone, including people who say they work for NairaFlow.',
  'Use a password you do not use on any other site.',
  'Check your transaction alerts and report anything you do not recognise straight away.',
  'Log out on shared or public devices.',
]
export function SecurityTipsCard() {
  return (
    <Card>
      <CardTitle icon={Lightbulb}>Security Tips</CardTitle>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-ink-700">{TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
    </Card>
  )
}

// ---------- switches ----------
/** Switch list for the keys the backend actually returned. Each switch applies at once and rolls back if the save fails. */
function SwitchList({ group, prefsApi, icons }) {
  const items = preferenceItems(prefsApi.prefs, group)
  return (
    <ul className="mt-2 divide-y divide-slate-100">
      {items.map((it) => (
        <Row key={it.key} icon={icons[it.key] || Bell} title={it.title} note={it.note}>
          <Toggle checked={it.value} disabled={Boolean(prefsApi.pending[it.key])} onChange={(v) => prefsApi.toggle(it.key, v)} label={it.title} />
        </Row>
      ))}
    </ul>
  )
}
const ICONS = { email_notifications: Mail, push_notifications: Smartphone, sms_notifications: Bell, login_alerts: BellRing }

export function LoginAlertsCard() {
  const api = usePreferences()
  if (!preferenceItems(api.prefs, 'security').length) return null
  return (
    <Card>
      <CardTitle icon={ShieldCheck}>Sign-in Alerts</CardTitle>
      <SwitchList group="security" prefsApi={api} icons={ICONS} />
    </Card>
  )
}

export function NotificationChannelsCard() {
  const api = usePreferences()
  if (api.isLoading) return <Card><Skeleton className="h-24 w-full" /></Card>
  if (api.isError && !api.unsupported && !api.supported) return <Card><ErrorState error={api.error} title="Couldn't load your preferences" onRetry={api.refetch} retrying={api.isFetching} className="!py-6" /></Card>
  if (!preferenceItems(api.prefs, 'channel').length) return null
  return (
    <Card>
      <CardTitle icon={Bell}>Notifications</CardTitle>
      <p className="mt-1 text-sm text-ink-500">Choose how we reach you.</p>
      <SwitchList group="channel" prefsApi={api} icons={ICONS} />
      <Link to="/dashboard/notifications" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-royal hover:underline">Notification centre</Link>
    </Card>
  )
}

/** Notification categories (used on the Notifications page). Hidden unless the backend has them. */
export function NotificationCategoriesCard() {
  const api = usePreferences()
  if (!preferenceItems(api.prefs, 'category').length) return null
  return (
    <Card>
      <CardTitle icon={Bell}>Notification Preferences</CardTitle>
      <SwitchList group="category" prefsApi={api} icons={ICONS} />
      <Link to="/dashboard/settings?tab=notifications" className="mt-3 flex items-center justify-center gap-2 rounded-full border border-royal/30 py-2.5 text-sm font-bold text-royal transition hover:bg-blue-50">Manage Preferences</Link>
    </Card>
  )
}

/** The one privacy switch that is real today: the dashboard balance mask, remembered on this device only. */
export function PrivacyCard() {
  const [hidden, toggle] = useBalanceHidden()
  return (
    <Card>
      <CardTitle icon={Lock}>Privacy</CardTitle>
      <p className="mt-1 text-sm text-ink-500">Control what is shown on screen.</p>
      <ul className="mt-2 divide-y divide-slate-100">
        <Row icon={EyeOff} title="Hide balance by default" note="Masks your balance on the dashboard. Saved on this device only."><Toggle checked={hidden} onChange={() => toggle()} label="Hide balance by default" /></Row>
      </ul>
    </Card>
  )
}

// ---------- devices ----------
export function DevicesCard() {
  const toast = useToast()
  const { sessions, supported, unsupported, isLoading, isError, error, refetch, isFetching, revoke, logoutOthers } = useSessions()
  const [confirmAll, setConfirmAll] = useState(false)
  const [revokingId, setRevokingId] = useState('')
  if (unsupported || (!isLoading && !isError && !supported)) return null
  const others = sessions.filter((s) => !s.current)

  const onRevoke = async (s) => {
    setRevokingId(s.id)
    try {
      await revoke.mutateAsync(s.id)
      toast.success(`${s.device} was logged out.`)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setRevokingId('')
    }
  }
  const onLogoutOthers = async () => {
    try {
      await logoutOthers.mutateAsync()
      toast.success('Other devices were logged out.')
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setConfirmAll(false)
    }
  }

  return (
    <Card>
      <CardTitle icon={Smartphone} action={others.length > 0 && <Button variant="outline" className="!px-4 !py-1.5" onClick={() => setConfirmAll(true)}>Log out other devices</Button>}>Device Management</CardTitle>
      <p className="mt-1 text-sm text-ink-500">Devices that are signed in to your account.</p>
      {isLoading ? (
        <div className="mt-4 space-y-3" role="status" aria-label="Loading devices">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
      ) : isError && !supported ? (
        <ErrorState error={error} title="Couldn't load your devices" onRetry={refetch} retrying={isFetching} className="!py-6" />
      ) : sessions.length === 0 ? (
        <p className="mt-4 text-sm text-ink-500">No other devices are signed in.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {sessions.map((s) => (
            <Row key={s.id} icon={s.mobile ? Smartphone : Laptop} title={s.device} note={s.note}>
              {s.current ? (
                <span className="rounded-full bg-brand-100 px-3 py-0.5 text-xs font-bold text-brand-700">This device</span>
              ) : (
                <Button variant="outline" className="!border-red-200 !px-3 !py-1 !text-xs !text-red-600 hover:!bg-red-50" loading={revokingId === s.id} loadingText="Logging out…" disabled={Boolean(revokingId)} onClick={() => onRevoke(s)} aria-label={`Log out ${s.device}`}>Log out</Button>
              )}
            </Row>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirmAll}
        title="Log out other devices?"
        description="Every device except this one will be signed out and will need to log in again."
        confirmLabel="Log out other devices"
        destructive
        loading={logoutOthers.isPending}
        onConfirm={onLogoutOthers}
        onCancel={() => setConfirmAll(false)}
      />
    </Card>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, BarChart3, Calendar, Camera, CheckCircle2, CircleAlert, Headphones, Lock, Pencil, ArrowRight, ShieldCheck, UserRound, Wallet, Zap, Bell, Phone } from 'lucide-react'
import { Card, CardTitle, InfoRow, naira } from '../../components/dashboard/ui.jsx'
import { Avatar, Button, ErrorState, Input, Skeleton, useToast } from '../../components/ui/index.js'
import KycTierChip from '../../components/shell/KycTierChip.jsx'
import { mapAuthError } from '../../lib/authErrors.js'
import { useKycBlock, useWalletBlock } from '../dashboard/useDashboardData.js'
import { AVATAR_RULES, memberSince, monthsSince, profileChanges } from './adapters.js'
import { useAvatarUpload, useProfile, useUpdateProfile } from './useAccountData.js'

// ---------- avatar ----------
/** Profile photo with a change button. Preview appears at once; a failed upload rolls back and offers Retry. */
export function AvatarEditor({ profile, className = 'h-20 w-20 sm:h-28 sm:w-28', textClass = 'text-2xl sm:text-4xl' }) {
  const toast = useToast()
  const upload = useAvatarUpload()
  const inputRef = useRef(null)
  const { status } = upload

  useEffect(() => {
    if (status === 'done') toast.success('Profile photo updated.')
  }, [status, toast])

  const pick = (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // picking the same file again must still fire onChange
    if (file) upload.start(file)
  }
  const accept = AVATAR_RULES.types.join(',')
  const sizeMb = Math.round(AVATAR_RULES.maxBytes / (1024 * 1024))

  return (
    <div className="flex shrink-0 flex-col items-center">
      <div className="relative">
        <Avatar src={upload.previewUrl} name={profile.name || profile.email} className={className} textClass={textClass} ringClass="ring-4 ring-brand-100" />
        <button
          type="button"
          aria-label="Change profile photo"
          disabled={upload.busy}
          onClick={() => inputRef.current?.click()}
          className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full border-2 border-white bg-royal-900 text-white transition hover:brightness-125 disabled:cursor-wait disabled:opacity-70"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
        </button>
        <input ref={inputRef} type="file" accept={accept} className="sr-only" tabIndex={-1} aria-label="Choose a profile photo" onChange={pick} />
      </div>
      <div className="mt-2 w-28 text-center text-xs sm:w-32" aria-live="polite">
        {upload.status === 'uploading' && (
          <div role="progressbar" aria-label="Photo upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={upload.progress}>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${upload.progress}%` }} /></div>
            <p className="mt-1 text-ink-500">Uploading… {upload.progress}%</p>
          </div>
        )}
        {upload.status === 'saving' && <p className="text-ink-500">Saving…</p>}
        {upload.status === 'error' && (
          <p role="alert" className="font-semibold text-red-600">
            {upload.message}{' '}
            {upload.canRetry && <button type="button" className="underline" onClick={upload.retry}>Try again</button>}
          </p>
        )}
        {upload.status === 'idle' && <p className="sr-only">JPG or PNG, up to {sizeMb} MB</p>}
      </div>
    </div>
  )
}

// ---------- identity header ----------
export function IdentityHeader() {
  const profile = useProfile()
  const { kyc } = useKycBlock()
  return (
    <div className="flex items-center gap-4 sm:gap-6">
      <AvatarEditor profile={profile} />
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-extrabold leading-tight tracking-tight text-royal-900 sm:text-4xl">{profile.name || 'Your profile'}</h1>
        <p className="mt-1 truncate text-sm text-ink-700 sm:text-lg">{profile.email}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {kyc && <KycTierChip tier={kyc.tier} />}
        </div>
      </div>
    </div>
  )
}

/** Right-hand card in the header: a way into security, plus last sign-in only when the backend tells us. */
export function SecurityLinkCard() {
  const profile = useProfile()
  const last = profile.lastLogin ? memberSince(profile.lastLogin) : ''
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-gradient-to-r from-brand-50 to-brand-100 px-5 py-4 ring-1 ring-brand-100 sm:flex-row sm:items-center sm:gap-5">
      <div className="flex items-center gap-4">
        <ShieldCheck className="h-12 w-12 shrink-0 fill-brand-500 text-white" aria-hidden="true" />
        <div className="leading-tight">
          <p className="font-extrabold text-royal-900">Keep your account secure</p>
          <p className="mt-1 text-xs text-ink-500">{last ? `Last sign-in: ${last}` : 'Review your password and devices'}</p>
        </div>
      </div>
      <Link to="/dashboard/settings?tab=security" className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-royal-900 shadow-soft transition hover:bg-brand-50">
        View Security <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  )
}

// ---------- personal info ----------
function EditProfileForm({ profile, onDone, onCancel }) {
  const toast = useToast()
  const update = useUpdateProfile()
  const [draft, setDraft] = useState({ name: profile.name, phone: profile.phone })
  const [errors, setErrors] = useState({})
  const [form, setForm] = useState('')
  const live = profileChanges(profile, draft)
  const set = (key) => (e) => {
    setDraft((d) => ({ ...d, [key]: e.target.value }))
    setErrors((er) => ({ ...er, [key]: undefined })) // editing a field clears its server error
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    if (update.isPending) return
    setForm('')
    const { errors: found, changes, phoneChanged } = profileChanges(profile, draft)
    setErrors(found)
    if (Object.keys(found).length) return
    if (!Object.keys(changes).length) {
      toast.info('No changes to save.')
      return onDone()
    }
    try {
      await update.mutateAsync(changes)
      toast.success(phoneChanged ? 'Profile updated. Your new phone number may need to be verified.' : 'Profile updated.')
      onDone()
    } catch (err) {
      const mapped = mapAuthError(err, ['name', 'phone'])
      setErrors(mapped.fields)
      setForm(mapped.form)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4" aria-label="Edit profile">
      <Input label="Full name" required autoComplete="name" maxLength={100} value={draft.name} onChange={set('name')} error={errors.name} />
      <div>
        <p className="mb-2 text-sm font-bold text-ink-700">Email address</p>
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold text-ink-700">{profile.email}</p>
        <p className="mt-1.5 text-xs text-ink-500">Your email can't be changed here. <Link to="/dashboard/help" className="font-bold text-brand-700 underline">Contact support</Link> if you need to change it.</p>
      </div>
      <Input label="Phone number" required type="tel" inputMode="tel" autoComplete="tel" value={draft.phone} onChange={set('phone')} error={errors.phone} hint="Nigerian number, e.g. 0803 123 4567" />
      {live.phoneChanged && !errors.phone && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> You're changing your phone number. The new number will need to be verified again.
        </p>
      )}
      {form && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{form}</p>}
      <div className="flex flex-wrap gap-3 pt-1">
        <Button type="submit" loading={update.isPending} loadingText="Saving…">Save changes</Button>
        <Button variant="outline" onClick={onCancel} disabled={update.isPending}>Cancel</Button>
      </div>
    </form>
  )
}

export function PersonalCard({ editing, onEdit, onStopEditing }) {
  const profile = useProfile()
  return (
    <Card role="tabpanel">
      <CardTitle
        icon={UserRound}
        action={!editing && (
          <button type="button" onClick={onEdit} className="inline-flex items-center gap-2 rounded-full border border-royal/30 px-4 py-1.5 text-sm font-bold text-royal transition hover:bg-blue-50">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit Profile
          </button>
        )}
      >
        Personal Information
      </CardTitle>
      {editing ? (
        <EditProfileForm profile={profile} onDone={onStopEditing} onCancel={onStopEditing} />
      ) : (
        <dl className="mt-3 divide-y divide-slate-100">
          <InfoRow label="Full Name">{profile.name || '—'}</InfoRow>
          <InfoRow label="Email Address">{profile.email || '—'}</InfoRow>
          <InfoRow label="Phone Number">{profile.phone || '—'}</InfoRow>
          {profile.createdAt && <InfoRow label="Member Since">{memberSince(profile.createdAt)}</InfoRow>}
        </dl>
      )}
    </Card>
  )
}

// ---------- account details ----------
export function AccountDetailsCard() {
  const profile = useProfile()
  const wallet = useWalletBlock()
  const kycQ = useKycBlock()
  const w = wallet.wallet
  const k = kycQ.kyc
  const loading = wallet.isLoading || kycQ.isLoading
  const error = wallet.isError ? wallet : kycQ.isError ? kycQ : null
  return (
    <Card role="tabpanel">
      <CardTitle icon={Wallet}>Account Details</CardTitle>
      {loading ? (
        <div className="mt-4 space-y-3" role="status" aria-label="Loading account details">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-5 w-full" />)}</div>
      ) : error ? (
        <ErrorState error={error.error} title="Couldn't load account details" onRetry={error.refetch} retrying={error.isFetching} className="!py-6" />
      ) : (
        <dl className="mt-3 divide-y divide-slate-100">
          <InfoRow label="Account Name">{profile.name || '—'}</InfoRow>
          {w && <InfoRow label="Wallet Status">{w.active ? 'Active' : w.status.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}</InfoRow>}
          {k?.tier !== null && k?.tier !== undefined && <InfoRow label="Account Tier"><KycTierChip tier={k.tier} /></InfoRow>}
          {k?.dailyLimitKobo != null && <InfoRow label="Daily Limit">{naira(k.dailyLimitKobo, 2)}</InfoRow>}
          {k?.dailyRemainingKobo != null && <InfoRow label="Left Today">{naira(k.dailyRemainingKobo, 2)}</InfoRow>}
          {k?.maxBalanceKobo != null && <InfoRow label="Max Balance">{naira(k.maxBalanceKobo, 2)}</InfoRow>}
          {profile.createdAt && <InfoRow label="Member Since">{memberSince(profile.createdAt)}</InfoRow>}
        </dl>
      )}
    </Card>
  )
}

// ---------- statistics (only what is real) ----------
export function StatsCard() {
  const profile = useProfile()
  const { wallet, isLoading } = useWalletBlock()
  const { kyc } = useKycBlock()
  const months = monthsSince(profile.createdAt)
  const tiles = [
    wallet?.balanceKobo != null && { icon: Wallet, value: naira(wallet.balanceKobo, 2), label: 'Wallet Balance' },
    kyc?.tier != null && { icon: BadgeCheck, value: `Tier ${kyc.tier}`, label: 'Verification' },
    months !== null && { icon: Calendar, value: months < 1 ? 'Under a month' : `${months} month${months === 1 ? '' : 's'}`, label: 'Member For' },
  ].filter(Boolean)
  if (!isLoading && tiles.length === 0) return null
  return (
    <Card>
      <CardTitle icon={BarChart3}>Account Statistics</CardTitle>
      {isLoading ? (
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3" role="status" aria-label="Loading statistics">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}</div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
          {tiles.map(({ icon: Icon, value, label }) => (
            <li key={label} className="rounded-2xl bg-blue-50/70 p-4 text-center ring-1 ring-blue-100/70">
              <span className="mx-auto grid h-9 w-9 place-items-center text-royal"><Icon className="h-6 w-6" aria-hidden="true" /></span>
              <p className="mt-1 break-words text-lg font-extrabold leading-tight text-royal-900">{value}</p>
              <p className="mt-0.5 text-xs text-ink-500">{label}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ---------- verification ----------
function StatusRow({ ok, label, to }) {
  return (
    <li className="flex items-center gap-3 py-3">
      {ok ? <CheckCircle2 className="h-6 w-6 shrink-0 fill-brand-500 text-white" aria-hidden="true" /> : <CircleAlert className="h-6 w-6 shrink-0 text-amber-500" aria-hidden="true" />}
      <span className="flex-1 font-semibold">{label}</span>
      {ok ? (
        <span className="rounded-full bg-brand-100 px-3 py-0.5 text-xs font-bold text-brand-700">Verified</span>
      ) : to ? (
        <Link to={to} className="rounded-full bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-700 hover:bg-amber-100">Verify now</Link>
      ) : (
        <span className="rounded-full bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-700">Not verified</span>
      )}
    </li>
  )
}

export function VerificationCard() {
  const { kyc, isLoading } = useKycBlock()
  return (
    <Card>
      <CardTitle icon={ShieldCheck}>Account Verification</CardTitle>
      <ul className="mt-3 divide-y divide-slate-100">
        {isLoading ? (
          <li className="py-3"><Skeleton className="h-6 w-full" /></li>
        ) : kyc?.tier != null ? (
          <>
            <StatusRow ok={kyc.tier >= 2} label="Identity Verified (BVN/NIN)" to="/dashboard/kyc" />
            <li className="flex items-center gap-3 py-3">
              <BadgeCheck className="h-6 w-6 shrink-0 fill-amber-400 text-white" aria-hidden="true" />
              <span className="flex-1 font-semibold">Account Tier</span>
              <KycTierChip tier={kyc.tier} />
            </li>
          </>
        ) : null}
      </ul>
    </Card>
  )
}

// ---------- quick actions + support ----------
export function QuickActionsCard({ onEdit }) {
  const cls = 'flex flex-col items-center gap-2 rounded-2xl bg-blue-50/70 px-3 py-4 text-center text-sm font-bold text-royal-900 ring-1 ring-blue-100/70 transition hover:bg-blue-100/70'
  return (
    <Card>
      <CardTitle icon={Zap}>Quick Actions</CardTitle>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button type="button" onClick={onEdit} className={cls}><Pencil className="h-6 w-6 text-royal" aria-hidden="true" />Update Profile</button>
        <button type="button" onClick={onEdit} className={cls}><Phone className="h-6 w-6 text-royal" aria-hidden="true" />Update Phone</button>
        <Link to="/dashboard/settings?tab=security" className={cls}><Lock className="h-6 w-6 text-royal" aria-hidden="true" />Change Password</Link>
        <Link to="/dashboard/notifications" className={cls}><Bell className="h-6 w-6 text-royal" aria-hidden="true" />Notifications</Link>
      </div>
    </Card>
  )
}

export function SupportCard() {
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-gradient-to-r from-blue-50 to-blue-100/70 p-5 ring-1 ring-blue-100 sm:flex-row sm:items-center">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white text-royal shadow-soft"><Headphones className="h-7 w-7" aria-hidden="true" /></span>
      <div className="flex-1 leading-tight">
        <p className="text-lg font-extrabold text-royal-900">Need Help?</p>
        <p className="mt-1 text-sm text-ink-500">Our support team is here to help you.</p>
      </div>
      <Link to="/dashboard/help" className="inline-flex items-center justify-center gap-2 rounded-full border border-royal-900 bg-white px-4 py-2 text-sm font-bold text-royal-900 transition hover:bg-blue-50">Contact Support <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
    </section>
  )
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, ShieldCheck, TriangleAlert, CheckCircle2, Clock } from 'lucide-react'
import { Button, Field, Input } from '../../components/ui/index.js'
import { useToast } from '../../components/ui/Toast.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useIdempotentSubmit } from '../../hooks/useIdempotentSubmit.js'
import { mapAuthError } from '../../lib/authErrors.js'
import { submitBusiness, submitDocuments, submitIdentity, submitSelfie, verifyIdentityOtp } from '../../lib/api/kyc.js'
import { DOC_TYPES, MB } from '../../lib/upload.js'
import { ID_DOCUMENT_TYPES, PROOF_OF_ADDRESS_HINT, addressErrors, businessErrors, digitsOnly, identityOutcome, idNumberError, otpError } from './adapters.js'
import { useFileUpload, useRefreshKyc } from './useKycData.js'
import { SelfieCapture, UploadField } from './UploadBlocks.jsx'

export function FormError({ children }) {
  if (!children) return null
  return <div role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{children}</span></div>
}

/** Terminal screen after a submission. Never says "verified" unless the backend did (kind 'verified'). */
export function SubmittedNotice({ kind = 'review', title, children }) {
  const done = kind === 'verified'
  const Icon = done ? CheckCircle2 : Clock
  return (
    <div className="flex flex-col items-center py-6 text-center" role="status" aria-live="polite" data-testid={`kyc-notice-${kind}`}>
      <span className={`grid h-16 w-16 place-items-center rounded-full ${done ? 'bg-brand-100 text-brand-600' : 'bg-amber-100 text-amber-700'}`}><Icon className="h-9 w-9" aria-hidden="true" /></span>
      <h2 className="mt-4 text-2xl font-extrabold text-royal-900">{title}</h2>
      <div className="mt-2 max-w-sm text-sm text-ink-500">{children}</div>
      <Link to="/dashboard/kyc" className="btn-primary mt-6">Back to verification</Link>
    </div>
  )
}

/** Shared by every step: runs a submission, maps errors, refreshes status/limits on success. */
function useStepSubmit(fn) {
  const refresh = useRefreshKyc()
  const sub = useIdempotentSubmit(fn)
  const run = async (values) => {
    const r = await sub.submit(values)
    if (r.ok) refresh()
    return r
  }
  return { sub, run }
}

// ---------- Tier 1 ----------
export function Tier1Form({ onDone }) {
  const { user } = useAuth()
  const selfie = useFileUpload('kyc_selfie')
  const { sub, run } = useStepSubmit((v, o) => submitSelfie(v, o))
  const [form, setForm] = useState('')
  const [fieldErr, setFieldErr] = useState('')
  const phone = user?.phone || user?.phone_number || ''
  const name = user?.full_name || user?.name || ''

  const onSubmit = async (e) => {
    e.preventDefault()
    setForm('')
    if (!selfie.publicId) return setFieldErr('Take or upload a selfie first.')
    setFieldErr('')
    const r = await run({ selfie_public_id: selfie.publicId })
    if (r.ok) onDone({ kind: 'review' })
    else if (r.confirming) setForm(r.error.message)
    else setForm(mapAuthError(r.error).form)
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <div className="rounded-2xl bg-slate-50 p-4 text-sm">
        <p className="font-bold text-ink-700">Confirm your details</p>
        <dl className="mt-2 grid gap-1 sm:grid-cols-2">
          <div><dt className="text-ink-500">Full name</dt><dd className="font-semibold">{name || 'Not set'}</dd></div>
          <div><dt className="text-ink-500">Phone number</dt><dd className="font-semibold">{phone || 'Not set'}</dd></div>
        </dl>
        <p className="mt-2 text-xs text-ink-500">Wrong details? <Link to="/dashboard/profile" className="font-bold text-brand-700 underline">Update your profile</Link> first.</p>
      </div>
      <SelfieCapture upload={selfie} />
      {fieldErr && <p role="alert" className="text-xs font-semibold text-red-600">{fieldErr}</p>}
      <FormError>{form}</FormError>
      <Button type="submit" className="w-full" loading={sub.isBusy} loadingText={sub.status === 'confirming' ? 'Confirming…' : 'Submitting…'} disabled={selfie.status === 'uploading' || !name || !phone}>Submit for verification</Button>
    </form>
  )
}

// ---------- Tier 2 ----------
const ID_TYPES = [{ value: 'bvn', label: 'BVN' }, { value: 'nin', label: 'NIN' }]

export function Tier2Form({ onDone }) {
  const toast = useToast()
  const [idType, setIdType] = useState('bvn')
  const [value, setValue] = useState('')
  const [show, setShow] = useState(false)
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState({})
  const [form, setForm] = useState('')
  const [step, setStep] = useState({ kind: 'form' }) // form | otp | mismatch | locked
  const [otp, setOtp] = useState('')
  const idSub = useStepSubmit((v, o) => submitIdentity(v, o))
  const otpSub = useStepSubmit((v, o) => verifyIdentityOtp(v, o))
  const label = idType === 'nin' ? 'NIN' : 'BVN'

  // The number never outlives this screen: cleared on unmount and as soon as the backend has answered.
  useEffect(() => () => setValue(''), [])

  const handleOutcome = (data) => {
    setValue('')
    const out = identityOutcome(data)
    if (out.kind === 'otp') setStep({ kind: 'otp', otpReference: out.otpReference, hint: out.hint })
    else if (out.kind === 'mismatch') setStep({ kind: 'mismatch' })
    else if (out.kind === 'verified') onDone({ kind: 'verified' })
    else if (out.kind === 'rejected') setForm(out.reason || 'We could not verify those details. Check them and try again.')
    else onDone({ kind: 'review' })
  }
  const handleError = (r, setter = setForm) => {
    if (r.confirming) return setter(r.error.message)
    if (['kyc_attempts_exceeded', 'rate_limited'].includes(r.error.code)) {
      setValue('')
      setStep({ kind: 'locked', message: r.error.message })
      return
    }
    if (r.error.code === 'kyc_mismatch') {
      setValue('')
      return setStep({ kind: 'mismatch' })
    }
    const { fields, form: f } = mapAuthError(r.error)
    setErrors(fields)
    setter(f)
  }

  const submit = async (e) => {
    e.preventDefault()
    setForm('')
    const next = {}
    const idErr = idNumberError(idType, value)
    if (idErr) next.id_number = idErr
    if (!consent) next.consent = 'You must agree to continue.'
    setErrors(next)
    if (Object.keys(next).length) return
    const r = await idSub.run({ id_type: idType, id_number: value, consent: true })
    if (r.ok) handleOutcome(r.data)
    else handleError(r)
  }
  const submitOtp = async (e) => {
    e.preventDefault()
    setForm('')
    const err = otpError(otp)
    if (err) return setErrors({ otp: err })
    setErrors({})
    const r = await otpSub.run({ otp, ...(step.otpReference ? { otp_reference: step.otpReference } : {}) })
    if (r.ok) {
      setOtp('')
      handleOutcome(r.data)
      toast?.success?.('Code accepted')
    } else handleError(r)
  }

  if (step.kind === 'locked')
    return (
      <div className="space-y-3" data-testid="kyc-locked">
        <FormError>{step.message}</FormError>
        <p className="text-sm text-ink-500">You can try again later or <Link to="/dashboard/help" className="font-bold text-brand-700 underline">contact support</Link>.</p>
      </div>
    )
  if (step.kind === 'mismatch')
    return (
      <div className="space-y-4" data-testid="kyc-mismatch">
        <FormError>The details you entered don't match the name on your NairaFlow account. Check that your profile name is your legal name, then try again.</FormError>
        <div className="flex flex-wrap gap-3">
          <Link to="/dashboard/profile" className="btn-outline">Update my profile</Link>
          <Button onClick={() => { setStep({ kind: 'form' }); setErrors({}) }}>Try again</Button>
        </div>
      </div>
    )
  if (step.kind === 'otp')
    return (
      <form onSubmit={submitOtp} noValidate className="space-y-4">
        <p className="text-sm text-ink-700">{step.hint || `Enter the code sent to the phone number linked to your ${label}.`}</p>
        <Input label="Verification code" required inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} error={errors.otp || errors.otp_reference} />
        <FormError>{form}</FormError>
        <Button type="submit" className="w-full" loading={otpSub.sub.isBusy} loadingText="Verifying…">Verify code</Button>
      </form>
    )

  return (
    <form onSubmit={submit} noValidate className="space-y-5" autoComplete="off">
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-ink-700">Verify with</legend>
        <div className="flex gap-3">
          {ID_TYPES.map((t) => (
            <label key={t.value} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold ${idType === t.value ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200'}`}>
              <input type="radio" name="id_type" value={t.value} checked={idType === t.value} onChange={() => { setIdType(t.value); setValue(''); setErrors({}) }} /> {t.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={`${label} (11 digits)`} required error={errors.id_number} hint={idType === 'bvn' ? 'Dial *565*0# on the phone linked to your bank to see your BVN.' : 'Your National Identification Number.'}>
        {(p) => (
          <div className={`field ${errors.id_number ? '!border-red-400' : ''}`}>
            <input {...p} name="id_number" type={show ? 'text' : 'password'} inputMode="numeric" autoComplete="off" autoCorrect="off" spellCheck={false} data-lpignore="true" maxLength={11} value={value} onChange={(e) => setValue(digitsOnly(e.target.value))} />
            <button type="button" onClick={() => setShow((s) => !s)} className="shrink-0 text-ink-500" aria-label={show ? `Hide ${label}` : `Show ${label}`} aria-pressed={show}>{show ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}</button>
          </div>
        )}
      </Field>
      <div className="rounded-2xl bg-blue-50 p-4 text-sm text-ink-700">
        <p className="flex items-center gap-2 font-bold text-royal-900"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> How we use your {label}</p>
        <p className="mt-1">We use it only to confirm that you are who you say you are, by checking your name against official records. We never see your bank balances or accounts, and we don't show or keep your {label} on this device.</p>
      </div>
      <div>
        <label className="flex items-start gap-3 text-sm text-ink-700">
          <input type="checkbox" className="mt-1 h-4 w-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} aria-invalid={errors.consent ? true : undefined} aria-describedby={errors.consent ? 'consent-err' : undefined} />
          <span>I agree that NairaFlow may verify my {label} and personal details with official identity databases.</span>
        </label>
        {errors.consent && <p id="consent-err" role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{errors.consent}</p>}
      </div>
      <FormError>{form}</FormError>
      <Button type="submit" className="w-full" loading={idSub.sub.isBusy} loadingText={idSub.sub.status === 'confirming' ? 'Confirming…' : 'Verifying…'}>Verify {label}</Button>
    </form>
  )
}

// ---------- Tier 3 ----------
export function Tier3Form({ onDone }) {
  const proof = useFileUpload('kyc_proof_of_address')
  const idDoc = useFileUpload('kyc_id_document')
  const { sub, run } = useStepSubmit((v, o) => submitDocuments(v, o))
  const [addr, setAddr] = useState({ street: '', city: '', state: '' })
  const [docType, setDocType] = useState(ID_DOCUMENT_TYPES[0].value)
  const [errors, setErrors] = useState({})
  const [form, setForm] = useState('')
  const set = (k) => (e) => setAddr((a) => ({ ...a, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setForm('')
    const next = addressErrors(addr)
    if (!proof.publicId) next.proof = 'Upload your proof of address.'
    if (!idDoc.publicId) next.idDoc = 'Upload your government ID.'
    setErrors(next)
    if (Object.keys(next).length) return
    const r = await run({
      address: { street: addr.street.trim(), city: addr.city.trim(), state: addr.state.trim() },
      proof_of_address_public_id: proof.publicId,
      id_document_type: docType,
      id_document_public_id: idDoc.publicId,
    })
    if (r.ok) onDone({ kind: 'review' })
    else if (r.confirming) setForm(r.error.message)
    else {
      const { fields, form: f } = mapAuthError(r.error)
      setErrors(fields)
      setForm(f)
    }
  }
  const uploading = proof.status === 'uploading' || idDoc.status === 'uploading'
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Input label="Street address" required autoComplete="street-address" value={addr.street} onChange={set('street')} error={errors.street || errors['address.street']} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="City / town" required autoComplete="address-level2" value={addr.city} onChange={set('city')} error={errors.city} />
        <Input label="State" required autoComplete="address-level1" value={addr.state} onChange={set('state')} error={errors.state} />
      </div>
      <div>
        <UploadField label="Proof of address" hint={`${PROOF_OF_ADDRESS_HINT} JPG, PNG or PDF, up to 5 MB.`} upload={proof} types={DOC_TYPES} maxBytes={5 * MB} />
        {errors.proof && <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{errors.proof}</p>}
      </div>
      <Field label="Government ID type" required>
        {(p) => (
          <select {...p} className="field w-full text-sm" value={docType} onChange={(e) => setDocType(e.target.value)}>
            {ID_DOCUMENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        )}
      </Field>
      <div>
        <UploadField label="Government ID" hint="A clear photo or scan of the whole ID. JPG, PNG or PDF, up to 5 MB." upload={idDoc} types={DOC_TYPES} maxBytes={5 * MB} />
        {errors.idDoc && <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{errors.idDoc}</p>}
      </div>
      <FormError>{form}</FormError>
      <Button type="submit" className="w-full" loading={sub.isBusy} loadingText="Submitting…" disabled={uploading}>Submit for review</Button>
    </form>
  )
}

// ---------- Merchant corporate KYC ----------
export function BusinessForm({ onDone }) {
  const cac = useFileUpload('kyc_cac_document')
  const { sub, run } = useStepSubmit((v, o) => submitBusiness(v, o))
  const [v, setV] = useState({ businessName: '', cacNumber: '', tin: '', directorName: '', directorIdType: 'bvn', directorIdNumber: '' })
  const [errors, setErrors] = useState({})
  const [form, setForm] = useState('')
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }))
  useEffect(() => () => setV((s) => ({ ...s, directorIdNumber: '' })), [])

  const submit = async (e) => {
    e.preventDefault()
    setForm('')
    const next = businessErrors(v)
    if (!cac.publicId) next.cac = 'Upload your CAC certificate.'
    setErrors(next)
    if (Object.keys(next).length) return
    const r = await run({
      business_name: v.businessName.trim(),
      cac_number: v.cacNumber.trim().toUpperCase(),
      tin: v.tin.trim(),
      cac_document_public_id: cac.publicId,
      directors: [{ full_name: v.directorName.trim(), id_type: v.directorIdType, id_number: v.directorIdNumber }],
    })
    setV((s) => ({ ...s, directorIdNumber: '' }))
    if (r.ok) onDone({ kind: 'review' })
    else if (r.confirming) setForm(r.error.message)
    else {
      const { fields, form: f } = mapAuthError(r.error)
      setErrors(fields)
      setForm(f)
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5" autoComplete="off">
      <Input label="Registered business name" required value={v.businessName} onChange={set('businessName')} error={errors.businessName || errors.business_name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="CAC registration number" required value={v.cacNumber} onChange={set('cacNumber')} error={errors.cacNumber || errors.cac_number} />
        <Input label="Tax Identification Number (TIN)" required inputMode="numeric" value={v.tin} onChange={set('tin')} error={errors.tin} />
      </div>
      <div>
        <UploadField label="CAC certificate" hint="JPG, PNG or PDF, up to 5 MB." upload={cac} />
        {errors.cac && <p role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{errors.cac}</p>}
      </div>
      <fieldset className="space-y-4 rounded-2xl bg-slate-50 p-4">
        <legend className="px-1 text-sm font-bold text-ink-700">Director</legend>
        <Input label="Director's full name" required autoComplete="off" value={v.directorName} onChange={set('directorName')} error={errors.directorName} />
        <Field label="ID type" required>
          {(p) => (
            <select {...p} className="field w-full text-sm" value={v.directorIdType} onChange={set('directorIdType')}>
              {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          )}
        </Field>
        <Input label={`Director's ${v.directorIdType.toUpperCase()} (11 digits)`} required type="password" inputMode="numeric" autoComplete="off" maxLength={11} value={v.directorIdNumber} onChange={(e) => setV((s) => ({ ...s, directorIdNumber: digitsOnly(e.target.value) }))} error={errors.directorIdNumber} />
      </fieldset>
      <FormError>{form}</FormError>
      <Button type="submit" className="w-full" loading={sub.isBusy} loadingText="Submitting…" disabled={cac.status === 'uploading'}>Submit business for review</Button>
    </form>
  )
}



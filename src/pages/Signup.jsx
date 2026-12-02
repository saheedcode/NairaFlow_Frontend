import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Building2, Gift, Headphones, Lock, Mail, Phone, ShieldCheck, User, UserPlus, Zap } from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import { Field, Spinner } from '../components/AuthBits.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import GoogleAuth from '../components/auth/GoogleAuth.jsx'
import PasswordStrength from '../components/auth/PasswordStrength.jsx'
import { mapAuthError } from '../lib/authErrors.js'
import { toApiPhone } from '../lib/phone.js'
import { validatePassword } from '../lib/password.js'
import { roleHome } from '../routes/roles.js'

const BENEFITS = [
  { icon: ShieldCheck, title: 'Bank-Level Security', text: 'Your data is always safe with us' },
  { icon: Zap, title: 'Instant Transactions', text: 'Send and receive money instantly' },
  { icon: Headphones, title: '24/7 Support', text: "We're here to help anytime" },
  { icon: Gift, title: 'Exciting Rewards', text: 'Get rewarded for using NairaFlow' },
]

function CardLogos() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3" aria-label="Supported card schemes">
      <span className="text-2xl font-black italic tracking-tight text-[#1a3a9c]">VISA</span>
      <span className="flex -space-x-3" aria-label="Mastercard">
        <span className="h-7 w-7 rounded-full bg-[#eb001b]" />
        <span className="h-7 w-7 rounded-full bg-[#f79e1b] mix-blend-multiply" />
      </span>
      <span className="text-xl font-extrabold tracking-tight text-[#c8102e]">Verve</span>
      <span className="text-sm font-extrabold text-[#0b2a6f]">Interswitch</span>
    </div>
  )
}

export default function Signup() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '', terms: false })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const { register } = useAuth()
  const navigate = useNavigate()

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  function validate() {
    const e = {}
    if (form.name.trim().length < 2) e.name = 'Enter your full name'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Enter a valid email address'
    if (!toApiPhone(form.phone)) e.phone = 'Enter a valid Nigerian phone number (e.g. 0803 123 4567 or +234 803 123 4567)'
    const pw = validatePassword(form.password)
    if (pw) e.password = pw
    if (form.confirm !== form.password) e.confirm = 'Passwords do not match'
    if (!form.terms) e.terms = 'Please accept the Terms of Service and Privacy Policy'
    return e
  }

  async function onSubmit(ev) {
    ev.preventDefault()
    if (loading) return
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setLoading(true)
    const email = form.email.trim().toLowerCase()
    try {
      const user = await register({
        full_name: form.name.trim(),
        email,
        phone: toApiPhone(form.phone),
        password: form.password,
        password_confirm: form.confirm,
      })
      setForm((f) => ({ ...f, password: '', confirm: '' })) // don't keep the password around
      navigate(roleHome(user?.role), { replace: true })
    } catch (err) {
      const mapped = mapAuthError(err, ['name', 'email', 'phone', 'password', 'confirm', 'terms'])
      setErrors({ ...mapped.fields, form: mapped.form })
    } finally {
      setLoading(false)
    }
  }

  function onGoogleDone({ user }) {
    navigate(roleHome(user?.role), { replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col hero-bg">
      <Navbar variant="signup" />

      <main className="mx-auto grid w-full max-w-7xl flex-1 items-start gap-8 px-4 py-8 sm:px-6 grid-cols-1 lg:grid-cols-[1.2fr_1fr] lg:items-stretch lg:gap-6 lg:px-8 lg:py-10">
        {/* Left */}
        <section className="relative hidden min-h-[720px] overflow-hidden rounded-[2.5rem] border border-white bg-gradient-to-br from-white via-sky-50 to-emerald-50 shadow-soft lg:mr-4 lg:block">
          <div className="absolute -right-28 bottom-[-14%] h-[560px] w-[560px] rounded-full bg-gradient-to-br from-brand-200 to-brand-500" aria-hidden="true" />
          <img src="/img/skyline.png" alt="" className="mask-skyline pointer-events-none absolute bottom-0 left-0 w-[320px] select-none opacity-40" />
          <img
            src="/img/woman.webp"
            alt="Smiling woman using the NairaFlow app on her phone"
            className="mask-left-soft absolute -right-[10%] bottom-0 h-[76%] w-auto select-none"
          />
          <div className="relative z-10 max-w-[58%] p-10 xl:p-12">
            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight xl:text-[2.5rem]">
              Create Your <span className="text-brand-600">NairaFlow</span> Account
            </h1>
            <p className="mt-5 max-w-xs text-lg leading-relaxed text-ink-700">
              Join millions of Nigerians enjoying fast, secure and reliable financial services.
            </p>
            <ul className="mt-7 space-y-4">
              {BENEFITS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex items-center gap-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-100/80 text-brand-600">
                    <Icon className="h-6 w-6" />
                  </span>
                  <span>
                    <span className="block font-bold">{title}</span>
                    <span className="block text-sm text-ink-500">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="absolute bottom-7 right-7 z-10 -rotate-3 rounded-2xl bg-brand-700/70 px-5 py-3 font-['Caveat'] text-3xl font-semibold leading-tight text-white backdrop-blur-sm">
            Smart Banking.<br />A Better Tomorrow.
          </p>
        </section>

        {/* Form */}
        <section className="mx-auto w-full max-w-[540px] lg:justify-self-end">
          <div className="rounded-3xl border border-white bg-white/95 p-6 shadow-card sm:p-9">
            <div className="flex flex-col items-center text-center">
              <span className="grid h-14 w-14 place-items-center rounded-full border-2 border-brand-500 bg-brand-50 text-brand-600">
                <UserPlus className="h-7 w-7" />
              </span>
              <h2 className="mt-3 text-3xl font-extrabold">Create Account</h2>
              <p className="mt-1 text-ink-700">Get started in just a few steps</p>
            </div>

            <form onSubmit={onSubmit} className="mt-6 space-y-3.5" noValidate>
              <Field id="name" icon={User} label="Full Name" placeholder="Enter your full name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
              <Field id="email" icon={Mail} type="email" label="Email Address" placeholder="Enter your email address" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
              <Field id="phone" icon={Phone} type="tel" label="Phone Number" placeholder="Enter your phone number" autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} />
              <Field id="password" icon={Lock} type="password" label="Password" placeholder="Create a strong password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
              <PasswordStrength password={form.password} />
              <Field id="confirm" icon={Lock} type="password" label="Confirm Password" placeholder="Confirm your password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />

              <div>
                <label className="inline-flex cursor-pointer items-start gap-3 text-sm text-ink-700">
                  <input type="checkbox" checked={form.terms} onChange={set('terms')} className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 accent-brand-600" />
                  <span>
                    I agree to the <Link to="/#terms" className="font-medium text-brand-600 underline">Terms of Service</Link> and <Link to="/#privacy" className="font-medium text-brand-600 underline">Privacy Policy</Link>
                  </span>
                </label>
                {errors.terms && <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">{errors.terms}</p>}
              </div>

              {errors.form && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">{errors.form}</p>}

              <button type="submit" disabled={loading} aria-busy={loading || undefined} className="btn-primary w-full !py-3.5 text-base disabled:opacity-70">
                {loading ? <Spinner /> : <>Create Account <ArrowRight className="h-5 w-5" /></>}
              </button>
            </form>

            <GoogleAuth onDone={onGoogleDone} />
            <p className="mt-5 text-center text-sm text-ink-700">
              Already have an account? <Link to="/login" className="font-bold text-brand-600 hover:underline">Sign In</Link>
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-100 bg-white/80">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 py-5 text-sm font-medium text-ink-700 sm:px-6 lg:flex-row lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-6 w-6 text-brand-600" /> Trusted by millions of Nigerians</span>
            <span className="inline-flex items-center gap-2"><Building2 className="h-6 w-6 text-royal" /> Licensed &amp; Regulated</span>
            <span className="inline-flex items-center gap-2"><Lock className="h-6 w-6 text-royal-900" /> Your Security, Our Priority</span>
          </div>
          <CardLogos />
        </div>
      </footer>
    </div>
  )
}

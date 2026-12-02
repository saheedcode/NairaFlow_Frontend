import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Headphones, Lock, Mail, ShieldCheck, Zap, ChevronDown, Globe } from 'lucide-react'
import Logo, { LogoMark } from '../components/Logo.jsx'
import Flag from '../components/Flag.jsx'
import { Field, Spinner } from '../components/AuthBits.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import GoogleAuth from '../components/auth/GoogleAuth.jsx'
import { useCountdown } from '../hooks/useCountdown.js'
import { nextFromSearch } from '../lib/safeNext.js'
import { roleHome } from '../routes/roles.js'

const BENEFITS = [
  { icon: Zap, title: 'Instant Transactions', text: 'Send and receive money instantly' },
  { icon: ShieldCheck, title: 'Bank-Level Security', text: 'Your data is always safe with us' },
  { icon: Headphones, title: '24/7 Support', text: "We're here to help anytime" },
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const BAD_CREDENTIALS = 'Incorrect email or password.'

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const lock = useCountdown(0)
  const { login } = useAuth()
  const navigate = useNavigate()
  const { search, state: routeState } = useLocation()
  const passwordReset = Boolean(routeState?.passwordReset)
  const next = nextFromSearch(search)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  async function onSubmit(e) {
    e.preventDefault()
    if (loading || lock.active) return
    const found = {}
    const email = form.email.trim()
    if (!email) found.email = 'Enter your email address'
    else if (!EMAIL_RE.test(email)) found.email = 'Enter a valid email address'
    if (!form.password) found.password = 'Enter your password'
    setErrors(found)
    if (Object.keys(found).length) return
    setLoading(true)
    try {
      const user = await login({ email, password: form.password })
      navigate(next || roleHome(user?.role), { replace: true })
    } catch (err) {
      if (err.status === 429) lock.start(err.retryAfter || 0)
      // 400/401 never say which of email/password was wrong.
      const networkFailure = err.isUnknownOutcome || err.status === 0 || err.status === 502 || err.status === 504 || err.code === 'network_error' || err.code === 'timeout'
      const message = networkFailure
        ? 'We couldn’t reach NairaFlow or the request timed out. Check your connection and try again.'
        : err.status === 400 || err.status === 401
          ? BAD_CREDENTIALS
          : err.status === 429
            ? 'Too many sign-in attempts. Please wait and try again.'
            : err.status >= 500
              ? 'NairaFlow is temporarily unavailable. Please try again in a few minutes.'
              : err.message || 'Something went wrong. Please try again.'
      setErrors({ form: message })
    } finally {
      setLoading(false)
    }
  }

  function onGoogleDone({ user }) {
    navigate(next || roleHome(user?.role), { replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col hero-bg">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <Logo />
        <button type="button" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-700">
          <Globe className="h-5 w-5" /> English <ChevronDown className="h-4 w-4" />
        </button>
      </header>

      <main className="relative mx-auto grid w-full max-w-7xl flex-1 items-center gap-8 px-4 pb-12 sm:px-6 grid-cols-1 lg:grid-cols-[1.3fr_1fr] lg:gap-0 lg:px-8">
        {/* Left: story panel with cut-out photo (hidden on small screens) */}
        <section className="relative order-2 hidden min-h-[700px] overflow-hidden rounded-[2.5rem] border border-white bg-gradient-to-br from-white via-sky-50 to-emerald-50 shadow-soft lg:order-1 lg:mr-8 lg:block">
          <div className="absolute -right-24 bottom-[-12%] h-[520px] w-[520px] rounded-full bg-gradient-to-br from-brand-200 to-brand-500" aria-hidden="true" />
          <div className="absolute right-[8%] top-[10%] h-24 w-24 rounded-full bg-brand-100/70" aria-hidden="true" />
          <img src="/img/skyline.png" alt="" className="mask-skyline pointer-events-none absolute bottom-0 left-0 w-[320px] select-none opacity-40" />
          <img
            src="/img/man.webp"
            alt="Smiling man using the NairaFlow app on his phone"
            className="absolute -right-[11%] bottom-0 h-[86%] w-auto select-none"
          />
          <div className="relative z-10 max-w-[58%] p-10 xl:p-12">
            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight xl:text-[2.5rem]">
              Welcome Back! Sign In to Your <span className="text-brand-600">NairaFlow</span> Account
            </h1>
            <p className="mt-5 max-w-xs text-lg leading-relaxed text-ink-700">
              Access your wallet, make payments, and manage your finances with ease.
            </p>
            <ul className="mt-7 space-y-5">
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
        </section>

        {/* Right: form card */}
        <section className="order-1 mx-auto w-full max-w-[520px] lg:order-2 lg:justify-self-end">
          <div className="rounded-3xl border border-white bg-white/95 p-6 shadow-card sm:p-10">
            <div className="flex flex-col items-center text-center">
              <LogoMark className="h-14 w-14" />
              <p className="mt-2 text-3xl font-extrabold tracking-tight text-ink-700">NairaFlow</p>
              <p className="mt-0.5 text-xs font-medium text-ink-500">Bank • Pay • Grow</p>
              <h2 className="mt-6 text-3xl font-extrabold">Sign In</h2>
              <p className="mt-1 text-ink-700">Enter your details to continue</p>
            </div>

            {passwordReset && (
              <p className="mt-5 rounded-xl bg-brand-50 px-4 py-3 text-center text-sm font-medium text-brand-700" role="status" data-testid="password-updated">
                Your password has been updated. Sign in with your new password.
              </p>
            )}
            {next && (
              <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-center text-sm font-medium text-ink-700" role="status" data-testid="sign-in-again">
                Please sign in again to continue.
              </p>
            )}

            <form onSubmit={onSubmit} className="mt-7 space-y-4" noValidate>
              <Field id="email" icon={Mail} type="email" inputMode="email" aria-label="Email address" placeholder="Email Address" autoComplete="username" value={form.email} onChange={set('email')} error={errors.email} />
              <Field id="password" icon={Lock} type="password" aria-label="Password" placeholder="Password" autoComplete="current-password" value={form.password} onChange={set('password')} error={errors.password} />

              <div className="flex items-center justify-end text-sm">
                <Link to="/forgot-password" className="font-bold text-brand-600 hover:underline">Forgot Password?</Link>
              </div>

              {errors.form && (
                <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700" role="alert">
                  {errors.form}
                </p>
              )}
              {lock.active && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800" role="status">Try again in {lock.remaining}s.</p>}

              <button type="submit" disabled={loading || lock.active} aria-busy={loading || undefined} className="btn-primary w-full !py-3.5 text-base disabled:opacity-70">
                {loading ? <Spinner /> : <>Sign In <ArrowRight className="h-5 w-5" /></>}
              </button>
            </form>

            <GoogleAuth onDone={onGoogleDone} />
            <p className="mt-6 text-center text-sm text-ink-700">
              Don't have an account? <Link to="/signup" className="font-bold text-brand-600 hover:underline">Create Account</Link>
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-100 bg-white/80">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-5 text-sm sm:px-6 md:flex-row lg:px-8">
          <Logo size="sm" />
          <nav className="flex items-center gap-4 font-medium text-ink-700" aria-label="Footer">
            {['About', 'Security', 'Help', 'Contact'].map((l, i) => (
              <span key={l} className="flex items-center gap-4">
                {i > 0 && <span className="h-4 w-px bg-slate-300" />}
                <Link to="/#contact" className="hover:text-brand-600">{l}</Link>
              </span>
            ))}
          </nav>
          <p className="inline-flex items-center gap-2 font-medium text-ink-700">
            <ShieldCheck className="h-6 w-6 text-brand-600" /> Trusted by millions of Nigerians <Flag className="h-5 w-7" />
          </p>
        </div>
      </footer>
    </div>
  )
}

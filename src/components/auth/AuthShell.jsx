import { Link } from 'react-router-dom'
import Logo from '../Logo.jsx'

/** Centered card layout for the small auth screens (verify, forgot/reset password, check-your-email). */
export default function AuthShell({ title, subtitle, icon: Icon, children }) {
  return (
    <div className="flex min-h-screen flex-col hero-bg">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <Logo />
        <Link to="/login" className="text-sm font-bold text-brand-600 hover:underline">Sign in</Link>
      </header>
      <main className="mx-auto flex w-full max-w-[520px] flex-1 items-start px-4 pb-12 pt-4 sm:pt-10">
        <div className="w-full rounded-3xl border border-white bg-white/95 p-6 shadow-card sm:p-10">
          <div className="flex flex-col items-center text-center">
            {Icon && (
              <span className="grid h-14 w-14 place-items-center rounded-full border-2 border-brand-500 bg-brand-50 text-brand-600">
                <Icon className="h-7 w-7" aria-hidden="true" />
              </span>
            )}
            <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-2 text-ink-700">{subtitle}</p>}
          </div>
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  )
}

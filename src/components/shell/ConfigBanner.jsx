import { Outlet } from 'react-router-dom'
import { env, isConfigBroken } from '../../lib/env.js'

/** Full-page notice shown instead of API-dependent routes when a production build has an invalid configuration. */
export function ConfigBanner({ problems = env.problems }) {
  return (
    <main role="alert" className="grid min-h-screen place-items-center bg-slate-50 px-4">
      <div className="max-w-lg rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-semibold text-ink-900">NairaFlow is not configured correctly</h1>
        <p className="mt-3 text-sm text-ink-700">
          This build cannot reach its server, so sign in and your account are unavailable. The public pages still work. Please tell whoever
          runs this site.
        </p>
        <ul className="mt-4 space-y-1 text-left text-sm text-ink-700">
          {problems.map((p) => (
            <li key={p}>- {p}</li>
          ))}
        </ul>
        <a href="/" className="btn-primary mt-6 inline-flex">
          Go to the home page
        </a>
      </div>
    </main>
  )
}

/** Layout route: wraps every API-dependent route. Marketing pages stay outside it. */
export function ConfigGate({ broken = isConfigBroken }) {
  return broken ? <ConfigBanner /> : <Outlet />
}

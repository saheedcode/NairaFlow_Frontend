import { useState } from 'react'
import { Link } from 'react-router-dom'
import { checkService } from '../lib/api/health.js'
import Logo from './Logo.jsx'

const STATUS_TEXT = {
  ok: 'All systems operational.',
  degraded: 'The service is reachable but not fully ready. Some things may be slow.',
  down: "We couldn't reach the service. It may be starting up; try again in a minute.",
}

/** One-shot check on click (no polling). Result is announced politely to screen readers. */
function ServiceStatus() {
  const [state, setState] = useState('idle') // idle | checking | ok | degraded | down
  const check = async () => {
    setState('checking')
    const { live, ready } = await checkService()
    setState(live && ready ? 'ok' : live ? 'degraded' : 'down')
  }
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button type="button" onClick={check} disabled={state === 'checking'} className="hover:text-brand-600 disabled:opacity-60">
        {state === 'checking' ? 'Checking…' : 'Service status'}
      </button>
      <span role="status" aria-live="polite" className="text-xs font-normal text-ink-500" data-testid="service-status-result">
        {STATUS_TEXT[state] || ''}
      </span>
    </span>
  )
}

export default function Footer() {
  return (
    <footer id="contact" className="border-t border-slate-100 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 py-8 text-sm text-ink-500 sm:px-6 md:flex-row lg:px-8">
        <Logo size="sm" />
        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-medium text-ink-700" aria-label="Footer">
          <Link to="/#about" className="hover:text-brand-600">About</Link>
          <Link to="/#contact" className="hover:text-brand-600">Security</Link>
          <Link to="/#contact" className="hover:text-brand-600">Help</Link>
          <a href="mailto:support@nairaflow.com" className="hover:text-brand-600">Contact</a>
          <ServiceStatus />
        </nav>
        <p>© {new Date().getFullYear()} NairaFlow. All rights reserved.</p>
      </div>
    </footer>
  )
}

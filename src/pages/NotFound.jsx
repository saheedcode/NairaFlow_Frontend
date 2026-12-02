import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { roleHome } from '../routes/roles.js'
import { usePageTitle } from '../hooks/usePageTitle.js'

/** 404. Works signed in or out (the link adapts). */
export default function NotFound() {
  const { isAuthenticated, role } = useAuth()
  usePageTitle('Page not found')
  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f8fd] px-4">
      <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-card">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-blue-50 text-royal">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-4 text-sm font-bold text-brand-600">Error 404</p>
        <h1 className="mt-1 text-2xl font-extrabold text-royal-900">We can't find that page</h1>
        <p className="mt-2 text-sm text-ink-700">The link may be broken or the page may have moved.</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to={isAuthenticated ? roleHome(role) : '/'} className="btn-primary">
            {isAuthenticated ? 'Go to my dashboard' : 'Go to home'}
          </Link>
          {!isAuthenticated && <Link to="/login" className="btn-outline">Log in</Link>}
        </div>
      </div>
    </main>
  )
}

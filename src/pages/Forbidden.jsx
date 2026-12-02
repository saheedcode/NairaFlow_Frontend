import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { roleHome } from '../routes/roles.js'
import { usePageTitle } from '../hooks/usePageTitle.js'

/** 403: signed in, but not allowed here. */
export default function Forbidden() {
  const { role } = useAuth()
  usePageTitle('Access denied')
  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f8fd] px-4">
      <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-card">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-red-50 text-red-600">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold">You don't have access to this page</h1>
        <p className="mt-2 text-sm text-ink-700">Your account doesn't have permission to view this area. If you think this is a mistake, contact support.</p>
        <Link to={roleHome(role)} className="btn-primary mt-6 inline-flex">Go to my dashboard</Link>
      </div>
    </main>
  )
}

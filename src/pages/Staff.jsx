import { Link } from 'react-router-dom'
import { Wrench } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { roleLabel } from '../routes/roles.js'
import { usePageTitle } from '../hooks/usePageTitle.js'

const COPY = {
  staff: {
    title: 'Your tools are not available yet',
    text: 'Tools for operations, support and cashier roles are not available yet. There are no customer money screens for your role.',
  },
  compliance: {
    title: 'Your compliance tools are on the way',
    text: 'Beneficiary review is not available in this app yet. There are no customer money screens for your role.',
  },
}

/** Landing for roles whose tools are not built (ops, support, cashier) and, until Part 36, compliance. Calls no API. */
export default function Staff({ area = 'staff' }) {
  const { user, logout } = useAuth()
  const copy = COPY[area] || COPY.staff
  usePageTitle(area === 'compliance' ? 'Compliance' : 'Staff tools')
  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f8fd] px-4">
      <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-card" data-testid="staff-home">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-700">
          <Wrench className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-4 text-sm font-bold text-brand-600">{roleLabel(user?.role)}{user?.full_name ? ` · ${user.full_name}` : ''}</p>
        <h1 className="mt-1 text-2xl font-extrabold text-royal-900">{copy.title}</h1>
        <p className="mt-2 text-sm text-ink-700">{copy.text}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/" className="btn-outline">Home</Link>
          <button type="button" onClick={logout} className="btn-primary">Log out</button>
        </div>
      </div>
    </main>
  )
}

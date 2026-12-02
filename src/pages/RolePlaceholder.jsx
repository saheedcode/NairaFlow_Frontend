import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

/**
 * Temporary landing for role areas built in later parts (Cashier: Part 16, Admin: Part 17). Does nothing else.
 * `embedded` = rendered inside the signed-in shell (which already has the header, menu and <main>).
 */
export default function RolePlaceholder({ title, part, embedded = false }) {
  const { logout } = useAuth()
  const card = (
    <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-card">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      <p className="mt-2 text-sm text-ink-700">Coming soon. This area is built in Part {part}.</p>
      {!embedded && (
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/" className="btn-outline">Home</Link>
          <button type="button" onClick={logout} className="btn-primary">Log out</button>
        </div>
      )}
    </div>
  )
  if (embedded) return <div className="mx-auto grid max-w-[1280px] place-items-center py-10">{card}</div>
  return <main className="grid min-h-screen place-items-center bg-[#f5f8fd] px-4">{card}</main>
}

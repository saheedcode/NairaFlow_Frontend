import { UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, InfoRow, PageHeader } from '../components/dashboard/ui.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { roleLabel } from '../routes/roles.js'

/** Profile fields are read-only: the backend exposes auth/me/ but no profile-update endpoint. */
export default function Profile() {
  usePageTitle('Profile')
  const { user } = useAuth()
  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[900px] space-y-6">
        <HeaderWash />
        <PageHeader icon={UserRound} title="Profile" subtitle="Your account details from the signed-in user record." />
        <Card>
          <dl className="divide-y divide-slate-100">
            <InfoRow label="Full name">{user?.full_name || '—'}</InfoRow>
            <InfoRow label="Email">{user?.email || '—'}</InfoRow>
            <InfoRow label="Phone">{user?.phone || '—'}</InfoRow>
            <InfoRow label="Role">{roleLabel(user?.role)}</InfoRow>
          </dl>
          <p className="mt-4 text-sm text-ink-500">Profile editing and avatar uploads are not available yet.</p>
          <Link to="/dashboard/settings" className="mt-4 inline-flex text-sm font-bold text-royal underline">Open settings</Link>
        </Card>
      </div>
    </DashboardLayout>
  )
}

import { useState } from 'react'
import { Eye, LogOut, Settings as SettingsIcon } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader, Toggle } from '../components/dashboard/ui.jsx'
import { Button } from '../components/ui/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useBalanceHidden } from '../features/dashboard/useDashboardData.js'
import { usePageTitle } from '../hooks/usePageTitle.js'

export default function Settings() {
  usePageTitle('Settings')
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [hidden, toggleHidden] = useBalanceHidden()
  const [busy, setBusy] = useState(false)

  async function signOut() {
    if (busy) return
    setBusy(true)
    try {
      await logout()
    } finally {
      navigate('/login', { replace: true })
    }
  }

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[900px] space-y-6">
        <HeaderWash />
        <PageHeader icon={SettingsIcon} title="Settings" subtitle="Only settings backed by the current API are available." />
        <Card>
          <h2 className="text-lg font-extrabold">This device</h2>
          <div className="mt-3 flex items-center gap-3 border-b border-slate-100 py-4">
            <Eye className="h-5 w-5 text-royal" aria-hidden="true" />
            <span className="flex-1"><span className="block font-bold">Hide wallet balance</span><span className="text-sm text-ink-500">Saved on this device only.</span></span>
            <Toggle checked={hidden} onChange={toggleHidden} label="Hide wallet balance on this device" />
          </div>
          <div className="flex items-center gap-3 border-b border-slate-100 py-4">
            <SettingsIcon className="h-5 w-5 text-royal" aria-hidden="true" />
            <span className="flex-1"><span className="block font-bold">Change password</span><span className="text-sm text-ink-500">Use password reset to change your password for now.</span></span>
            <Link to="/forgot-password" className="text-sm font-bold text-royal underline">Reset password</Link>
          </div>
          <div className="flex items-center gap-3 py-4">
            <LogOut className="h-5 w-5 text-royal" aria-hidden="true" />
            <span className="flex-1"><span className="block font-bold">Sign out</span><span className="text-sm text-ink-500">End this session on this device.</span></span>
            <Button variant="outline" onClick={signOut} loading={busy} loadingText="Signing out…">Sign out</Button>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  )
}

import { useState } from 'react'
import { Eye, LogOut, Settings as SettingsIcon, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import DashboardLayout from '../components/dashboard/DashboardLayout.jsx'
import { Card, HeaderWash, PageHeader, Toggle } from '../components/dashboard/ui.jsx'
import { Button } from '../components/ui/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useBalanceHidden } from '../features/dashboard/useDashboardData.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { useMockFinance } from '../context/MockFinanceContext.jsx'

export default function Settings() {
  usePageTitle('Settings')
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [hidden, toggleHidden] = useBalanceHidden()
  const [busy, setBusy] = useState(false)
  const { state, setPin: setTransactionPin, verifyPin, resetPin } = useMockFinance()
  const [pinLength, setPinLength] = useState('4')
  const [pin, setPinInput] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [oldPin, setOldPin] = useState('')
  const [pinMessage, setPinMessage] = useState('')

  async function signOut() {
    if (busy) return
    setBusy(true)
    try {
      await logout()
    } finally {
      navigate('/login', { replace: true })
    }
  }

  async function createTransactionPin() {
    setPinMessage('')
    if (pin.length !== Number(pinLength) || pin !== confirmPin) {
      setPinMessage(`Enter matching ${pinLength}-digit PIN values.`)
      return
    }
    await setTransactionPin(pin)
    setPinInput('')
    setConfirmPin('')
    setPinMessage('Transaction PIN created successfully.')
  }

  async function changeTransactionPin() {
    setPinMessage('')
    const checked = await verifyPin(oldPin)
    if (!checked.ok) {
      setPinMessage(checked.reason === 'locked' ? 'Transaction PIN is temporarily locked.' : 'The current PIN is incorrect.')
      return
    }
    if (pin.length !== Number(pinLength) || pin !== confirmPin) {
      setPinMessage(`Enter matching ${pinLength}-digit new PIN values.`)
      return
    }
    await setTransactionPin(pin)
    setOldPin('')
    setPinInput('')
    setConfirmPin('')
    setPinMessage('Transaction PIN changed successfully.')
  }

  function forgotTransactionPin() {
    resetPin()
    setPinInput('')
    setConfirmPin('')
    setPinMessage('Mock reset complete. Create a new transaction PIN below.')
  }

  return (
    <DashboardLayout>
      <div className="relative mx-auto max-w-[900px] space-y-6">
        <HeaderWash />
        <PageHeader icon={SettingsIcon} title="Settings" subtitle="Manage device preferences and your mock transaction security." />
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
        <Card>
          <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-full bg-violet-100 text-violet-700"><ShieldCheck className="h-5 w-5" /></span><div><h2 className="text-lg font-extrabold">Transaction PIN</h2><p className="text-sm text-ink-500">{state.pinHash ? `Active • ${state.pinLength}-digit PIN` : 'Not created'}</p></div></div>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-bold">PIN length<select value={pinLength} onChange={(e) => setPinLength(e.target.value)} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3"><option value="4">4 digits</option><option value="6">6 digits</option></select></label>
            {state.pinHash && <label className="text-sm font-bold">Current PIN<input type="password" inputMode="numeric" maxLength={state.pinLength || 6} value={oldPin} onChange={(e) => setOldPin(e.target.value.replace(/\D/g,''))} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3" /></label>}
            <label className="text-sm font-bold">{state.pinHash ? 'New PIN' : 'New PIN'}<input type="password" inputMode="numeric" maxLength={Number(pinLength)} value={pin} onChange={(e) => setPinInput(e.target.value.replace(/\D/g,''))} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3" /></label>
            <label className="text-sm font-bold">Confirm PIN<input type="password" inputMode="numeric" maxLength={Number(pinLength)} value={confirmPin} onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g,''))} className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3" /></label>
          </div>
          {pinMessage && <p role="status" className="mt-4 rounded-xl bg-brand-50 p-3 text-sm font-semibold text-brand-700">{pinMessage}</p>}
          <div className="mt-5 flex flex-wrap gap-3">
            <Button onClick={state.pinHash ? changeTransactionPin : createTransactionPin}>{state.pinHash ? 'Change PIN' : 'Create PIN'}</Button>
            {state.pinHash && <Button variant="outline" onClick={forgotTransactionPin}>Forgot PIN</Button>}
          </div>
        </Card>
      </div>
    </DashboardLayout>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import Modal from '../ui/Modal.jsx'
import Button from '../ui/Button.jsx'
import { useMockFinance } from '../../context/MockFinanceContext.jsx'

export default function PinModal({ open, title = 'Enter transaction PIN', onClose, onSuccess, actionLabel = 'Confirm', dismissible = true }) {
  const { state, verifyPin } = useMockFinance()
  const [digits, setDigits] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef(null)
  const length = state.pinLength || 4

  useEffect(() => {
    if (open) {
      setDigits('')
      setError('')
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  async function submit(e) {
    e?.preventDefault()
    if (digits.length !== length) {
      setError(`Enter your ${length}-digit PIN.`)
      return
    }
    setBusy(true)
    const result = await verifyPin(digits)
    setBusy(false)
    setDigits('')
    if (!result.ok) {
      if (result.reason === 'no_pin') setError('Create a transaction PIN in Settings before continuing.')
      else if (result.reason === 'locked') setError('PIN verification is temporarily locked. Try again in 5 minutes.')
      else setError(`Incorrect PIN. ${result.remaining} attempt${result.remaining === 1 ? '' : 's'} remaining.`)
      return
    }
    await onSuccess?.()
  }

  return (
    <Modal open={open} onClose={onClose} title={title} description="Frontend mock PIN verification is not production security." dismissible={!busy && dismissible}>
      <form onSubmit={submit}>
        <div className="mb-4 flex justify-center gap-2" onClick={() => inputRef.current?.focus()}>
          {Array.from({ length }).map((_, i) => (
            <span key={i} className="grid h-12 w-11 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-xl font-black text-royal-900 shadow-sm">
              {digits[i] ? (visible ? digits[i] : '•') : ''}
            </span>
          ))}
        </div>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-royal" aria-hidden="true" />
          <input
            ref={inputRef}
            type={visible ? 'text' : 'password'}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={length}
            value={digits}
            onChange={(e) => setDigits(e.target.value.replace(/\D/g, '').slice(0, length))}
            onKeyDown={(e) => { if (e.key === 'Backspace' && !digits) setError('') }}
            aria-label={`${length}-digit transaction PIN`}
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-12 text-center text-lg tracking-[0.35em] outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
          />
          <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Hide PIN' : 'Show PIN'} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-ink-500 hover:bg-slate-100">
            {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>
        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <Button type="submit" className="mt-5 w-full" loading={busy} loadingText="Verifying…">{actionLabel}</Button>
      </form>
    </Modal>
  )
}

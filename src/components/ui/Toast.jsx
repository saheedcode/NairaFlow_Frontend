import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'

const ToastContext = createContext(null)
const TONES = { success: 'bg-brand-600 text-white', error: 'bg-red-600 text-white', info: 'bg-royal-900 text-white' }

/** Toasts render inside an aria-live region so screen readers announce them. */
export function ToastProvider({ children, duration = 5000 }) {
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)
  const timers = useRef(new Map())
  const [announcement, setAnnouncement] = useState('')
  const announceTick = useRef(0)

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setToasts((t) => t.filter((x) => x.id !== id))
  }, [])

  const push = useCallback(
    (tone, message) => {
      const id = ++idRef.current
      setToasts((t) => [...t.slice(-3), { id, tone, message }])
      timers.current.set(id, setTimeout(() => dismiss(id), duration))
      return id
    },
    [dismiss, duration]
  )

  useEffect(() => {
    const map = timers.current
    return () => map.forEach(clearTimeout)
  }, [])

  // Screen-reader-only announcements for status changes (offline, maintenance, route changes...) with no visible toast.
  // Plain aria-live (no role) so it never collides with the toast status/alert regions. A trailing nbsp toggle makes
  // repeated identical messages announce again.
  const announce = useCallback((message) => {
    announceTick.current += 1
    setAnnouncement(message ? message + (announceTick.current % 2 ? '' : '\u00a0') : '')
  }, [])

  const api = useMemo(
    () => ({ success: (m) => push('success', m), error: (m) => push('error', m), info: (m) => push('info', m), dismiss, announce }),
    [push, dismiss, announce]
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="live-announcer">{announcement}</div>
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex flex-col items-center gap-2 px-4">
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-2">
          {toasts.filter((t) => t.tone !== 'error').map((t) => <ToastItem key={t.id} toast={t} onClose={dismiss} />)}
        </div>
        <div role="alert" aria-live="assertive" className="flex flex-col items-center gap-2">
          {toasts.filter((t) => t.tone === 'error').map((t) => <ToastItem key={t.id} toast={t} onClose={dismiss} />)}
        </div>
      </div>
    </ToastContext.Provider>
  )
}

function ToastItem({ toast, onClose }) {
  return (
    <div className={`pointer-events-auto flex max-w-md items-start gap-3 rounded-2xl px-4 py-3 text-sm font-semibold shadow-card ${TONES[toast.tone]}`}>
      <span className="flex-1">{toast.message}</span>
      <button type="button" onClick={() => onClose(toast.id)} aria-label="Dismiss notification" className="rounded-full p-0.5 hover:bg-white/20">
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}

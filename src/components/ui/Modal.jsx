import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

const FOCUSABLE = 'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'

/**
 * Accessible dialog: portal, focus trap, Escape to close, scroll lock, focus returns to the opener.
 * `dismissible={false}` blocks Escape/backdrop (use while a money action is in flight).
 * `printable` lets the print stylesheet flow the dialog onto the page (no fixed box, no scroll clipping), so an
 * element with id="receipt" inside it prints in full and everything else stays hidden.
 */
export default function Modal({ open, onClose, title, description, children, footer, dismissible = true, role = 'dialog', initialFocusRef, className = '', printable = false }) {
  const panelRef = useRef(null)
  const titleId = useId()
  const descId = useId()
  const onCloseRef = useRef(onClose)
  const dismissRef = useRef(dismissible)
  useEffect(() => {
    onCloseRef.current = onClose
    dismissRef.current = dismissible
  })

  useEffect(() => {
    if (!open) return undefined
    const opener = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const panel = panelRef.current
    const first = initialFocusRef?.current || panel.querySelector(FOCUSABLE) || panel
    first.focus()

    const onKey = (e) => {
      if (e.key === 'Escape' && dismissRef.current) {
        e.stopPropagation()
        onCloseRef.current?.()
        return
      }
      if (e.key !== 'Tab') return
      const items = [...panel.querySelectorAll(FOCUSABLE)]
      if (!items.length) {
        e.preventDefault()
        panel.focus()
        return
      }
      const firstEl = items[0]
      const lastEl = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === firstEl || document.activeElement === panel)) {
        e.preventDefault()
        lastEl.focus()
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault()
        firstEl.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      opener?.focus?.()
    }
  }, [open, initialFocusRef])

  if (!open) return null
  return createPortal(
    <div className={`fixed inset-0 z-[70] grid place-items-center p-4 ${printable ? 'print-modal' : ''}`}>
      <div className="modal-backdrop absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => dismissible && onClose?.()} aria-hidden="true" />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={`modal-panel relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-card outline-none ${printable ? 'print-modal-panel' : ''} ${className}`}
      >
        {dismissible && (
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-1.5 text-ink-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        )}
        <h2 id={titleId} className="pr-8 text-xl font-extrabold text-royal-900">{title}</h2>
        {description && <p id={descId} className="mt-1.5 text-sm text-ink-500">{description}</p>}
        <div className="mt-4">{children}</div>
        {footer && <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

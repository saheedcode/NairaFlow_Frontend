import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export function Field({ icon: Icon, label, type = 'text', error, id, ...props }) {
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  return (
    <div>
      <label
        htmlFor={id}
        className={`field ${error ? '!border-red-400 !ring-red-400/15' : ''}`}
      >
        {Icon && <Icon className="h-5 w-5 shrink-0 text-ink-700" aria-hidden="true" />}
        <span className="flex min-w-0 flex-1 flex-col">
          {label && <span className="text-xs font-semibold text-ink-700">{label}</span>}
          <input id={id} type={isPassword && show ? 'text' : type} aria-invalid={!!error} {...props} />
        </span>
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="rounded-md p-1 text-ink-500 hover:text-ink"
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            {show ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
          </button>
        )}
      </label>
      {error && <p className="mt-1.5 px-1 text-xs font-medium text-red-600" role="alert">{error}</p>}
    </div>
  )
}

export function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.700 2.400 30.300 0 24 0 14.600 0 6.500 5.400 2.600 13.200l7.800 6.100C12.300 13.600 17.700 9.500 24 9.500z" />
      <path fill="#4285F4" d="M46.500 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.700c-.6 3-2.300 5.500-4.800 7.200l7.500 5.800c4.400-4.100 7.100-10.100 7.100-17.500z" />
      <path fill="#FBBC05" d="M10.400 28.700c-.5-1.400-.8-3-.8-4.700s.3-3.200.8-4.700l-7.800-6.100C.900 16.500 0 20.100 0 24s.9 7.500 2.600 10.800l7.800-6.100z" />
      <path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.500-5.800c-2.100 1.400-4.800 2.300-8.400 2.300-6.300 0-11.700-4.100-13.600-9.800l-7.800 6.100C6.500 42.600 14.600 48 24 48z" />
    </svg>
  )
}

export function Divider({ children = 'or' }) {
  return (
    <div className="flex items-center gap-4 text-sm text-ink-500" role="separator">
      <span className="h-px flex-1 bg-slate-200" />
      {children}
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  )
}

export function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
}

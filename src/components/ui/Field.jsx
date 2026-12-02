import { forwardRef, useId } from 'react'

/**
 * Label + hint + error wiring. Children is a render function that receives the aria props:
 *   <Field label="Email" error={errors.email}>{(p) => <input {...p} type="email" />}</Field>
 */
export function Field({ label, error, hint, required, className = '', children }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errId = error ? `${id}-err` : undefined
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined
  const inputProps = { id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined, 'aria-required': required || undefined }
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-2 block text-sm font-bold text-ink-700">
          {label} {required && <span aria-hidden="true" className="text-red-600">*</span>}
        </label>
      )}
      {children(inputProps)}
      {hint && !error && <p id={hintId} className="mt-1.5 text-xs text-ink-500">{hint}</p>}
      {error && <p id={errId} role="alert" className="mt-1.5 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  )
}

/** Labelled text input using the app's `.field` look. `error` is a string. */
export const Input = forwardRef(function Input({ label, error, hint, required, prefix, className = '', ...rest }, ref) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className}>
      {(p) => (
        <div className={`field ${error ? '!border-red-400' : ''}`}>
          {prefix && <span className="shrink-0 font-bold text-ink-500">{prefix}</span>}
          <input ref={ref} required={required} {...p} {...rest} />
        </div>
      )}
    </Field>
  )
})

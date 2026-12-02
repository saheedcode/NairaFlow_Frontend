import { forwardRef } from 'react'
import { Field } from './Field.jsx'
import { MONEY_ERROR_MESSAGES, formatNaira, parseNairaToKobo } from '../../lib/money.js'

/** Keep only digits and ONE decimal point, max 2 decimals. Commas are dropped while typing. */
export function sanitizeMoneyText(raw) {
  let s = String(raw ?? '').replace(/[^\d.]/g, '')
  const dot = s.indexOf('.')
  if (dot !== -1) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '').slice(0, 2)
  return s
}

/**
 * Kobo-safe naira input. `value` is the typed text (a string). `onChange(text, parsed)` gets the sanitised text and
 * `parseNairaToKobo` result ({kobo, error}). Pass min/max in kobo. `error` overrides the built-in validation message
 * (use it for server errors); built-in messages appear only after the field is touched (`showErrors`).
 */
const MoneyInput = forwardRef(function MoneyInput({ label = 'Amount', value, onChange, min, max, allowZero, error, showErrors = false, hint, required, className = '', ...rest }, ref) {
  const parsed = parseNairaToKobo(value ?? '', { min, max, allowZero })
  const builtIn = showErrors && value ? MONEY_ERROR_MESSAGES[parsed.error] : null
  const shown = error || builtIn || undefined
  return (
    <Field label={label} error={shown} hint={hint} required={required} className={className}>
      {(p) => (
        <div className={`field ${shown ? '!border-red-400' : ''}`}>
          <span className="shrink-0 font-bold text-ink-500" aria-hidden="true">₦</span>
          <input
            ref={ref}
            {...p}
            {...rest}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={value ?? ''}
            onChange={(e) => {
              const text = sanitizeMoneyText(e.target.value)
              onChange?.(text, parseNairaToKobo(text, { min, max, allowZero }))
            }}
            onBlur={(e) => {
              const r = parseNairaToKobo(e.target.value, { min, max, allowZero })
              if (r.kobo !== null) onChange?.(formatNaira(r.kobo).slice(1), r) // "1000" -> "1,000.00"
              rest.onBlur?.(e)
            }}
          />
        </div>
      )}
    </Field>
  )
})
export default MoneyInput

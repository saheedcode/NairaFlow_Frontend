import { forwardRef } from 'react'

const VARIANTS = {
  primary: 'btn-primary',
  outline: 'btn-outline',
  ghost: 'btn text-ink-700 hover:bg-slate-100',
  danger: 'btn bg-red-600 text-white hover:bg-red-700',
}

/** Button with a loading state. Loading disables the button and sets aria-busy (no double submits). */
const Button = forwardRef(function Button({ variant = 'primary', loading = false, loadingText, disabled, className = '', children, type = 'button', ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${VARIANTS[variant] || VARIANTS.primary} disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...rest}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
      {loading && loadingText ? loadingText : children}
    </button>
  )
})
export default Button

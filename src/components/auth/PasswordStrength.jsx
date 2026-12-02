import { passwordStrength } from '../../lib/password.js'

const BAR = ['bg-slate-200', 'bg-red-500', 'bg-amber-500', 'bg-lime-500', 'bg-brand-600']

/** Meter with a text label (never colour only). */
export default function PasswordStrength({ password }) {
  const { score, label } = passwordStrength(password)
  if (!password) return null
  return (
    <div className="mt-2 px-1" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= score ? BAR[score] : 'bg-slate-200'}`} />
        ))}
      </div>
      <p className="mt-1 text-xs font-semibold text-ink-700">Password strength: {label}</p>
    </div>
  )
}

import { Link } from 'react-router-dom'

export function LogoMark({ className = 'h-10 w-10' }) {
  const id = 'nf-grad-' + Math.random().toString(36).slice(2, 7)
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#10b981" />
          <stop offset=".55" stopColor="#0ea5a4" />
          <stop offset="1" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <path
        d="M6 54V19c0-8 8-10 13-4l21 25V12c0-2 1.5-3 3.5-3H55c2 0 3 1.500 3 3v33c0 8-8 10-13 4L24 25v26c0 2-1.500 3-3.500 3H9c-2 0-3-1-3-3z"
        fill={`url(#${id})`}
      />
    </svg>
  )
}

export default function Logo({ size = 'md', tagline = true, to = '/' }) {
  const s = {
    sm: ['h-8 w-8', 'text-xl', 'text-[10px]'],
    md: ['h-10 w-10', 'text-2xl', 'text-xs'],
    lg: ['h-14 w-14', 'text-4xl', 'text-sm'],
  }[size]
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="NairaFlow home">
      <LogoMark className={s[0]} />
      <span className="flex flex-col leading-none">
        <span className={`${s[1]} font-extrabold tracking-tight text-ink-700`}>NairaFlow</span>
        {tagline && <span className={`${s[2]} mt-1 font-medium text-ink-500`}>Bank • Pay • Grow</span>}
      </span>
    </Link>
  )
}

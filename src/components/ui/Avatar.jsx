import { useEffect, useState } from 'react'
import { initialsOf } from '../../lib/initials.js'

/**
 * Profile photo, or the user's initials when there is no photo (or it fails to load). Decorative: the name is always
 * shown next to it, so the image has empty alt text and the initials are hidden from screen readers.
 */
export default function Avatar({ src, name, className = 'h-11 w-11', textClass = 'text-sm', ringClass = 'ring-2 ring-white' }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  if (src && !failed) {
    return <img src={src} alt="" onError={() => setFailed(true)} className={`shrink-0 rounded-full bg-slate-100 object-cover ${ringClass} ${className}`} />
  }
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-brand-100 font-extrabold text-brand-700 ${ringClass} ${className} ${textClass}`}>
      {initialsOf(name)}
    </span>
  )
}

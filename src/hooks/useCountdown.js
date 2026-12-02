import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Whole-second countdown. `start(n)` begins (or restarts) at n seconds; `remaining` hits 0 and stops.
 * Used for rate-limit lockouts and resend cooldowns.
 */
export function useCountdown(initial = 0) {
  const [remaining, setRemaining] = useState(initial)
  const endsAt = useRef(initial > 0 ? Date.now() + initial * 1000 : 0)

  const start = useCallback((seconds) => {
    const n = Math.max(0, Math.ceil(Number(seconds) || 0))
    endsAt.current = Date.now() + n * 1000
    setRemaining(n)
  }, [])

  useEffect(() => {
    if (remaining <= 0) return undefined
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt.current - Date.now()) / 1000))
      setRemaining(left)
    }, 500)
    return () => clearInterval(id)
  }, [remaining > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  return { remaining, active: remaining > 0, start }
}

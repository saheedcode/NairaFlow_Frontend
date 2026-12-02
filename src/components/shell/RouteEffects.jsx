import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { getTitleOverride, subscribeTitle } from '../../lib/pageTitle.js'
import { formatTitle, titleForPath } from '../../lib/routeMeta.js'

const useTitleOverride = () => useSyncExternalStore(subscribeTitle, getTitleOverride, () => null)

/**
 * Per-navigation housekeeping, rendered once inside the router:
 *  - document.title (route default, or the page's usePageTitle override)
 *  - moves keyboard/screen-reader focus to the page heading after a route change (not on first load, not for ?query/#hash-only changes)
 * Lazy pages mount a moment after the route changes, so we look for the heading for ~1s.
 */
export default function RouteEffects() {
  const { pathname } = useLocation()
  const override = useTitleOverride()
  const first = useRef(true)

  useEffect(() => {
    document.title = formatTitle(override || titleForPath(pathname))
  }, [pathname, override])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return undefined
    }
    let tries = 0
    const timer = setInterval(() => {
      tries += 1
      const target = document.querySelector('main h1') || (tries >= 20 ? document.querySelector('main') : null)
      if (!target) return
      clearInterval(timer)
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true })
    }, 50)
    return () => clearInterval(timer)
  }, [pathname])

  return null
}

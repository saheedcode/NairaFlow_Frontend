import { useEffect } from 'react'
import { setTitleOverride } from '../lib/pageTitle.js'

/** Override the default route title (e.g. "Transaction NF-123"). Cleared automatically when the page unmounts. */
export function usePageTitle(title) {
  useEffect(() => {
    if (!title) return undefined
    setTitleOverride(title)
    return () => setTitleOverride(null)
  }, [title])
}

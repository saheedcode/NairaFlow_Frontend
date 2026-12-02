import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Search text that lives in local state while you type and is written to the URL after a short pause (or on Enter).
 * When the URL changes from elsewhere (the header search box, Back, Clear filters) the text follows it.
 */
export function useSearchBox(urlValue, commit, max = 64) {
  const [text, setText] = useState(urlValue)
  const committed = useRef(urlValue)
  const commitRef = useRef(commit)
  useEffect(() => {
    commitRef.current = commit
  })
  useEffect(() => {
    if (urlValue !== committed.current) {
      committed.current = urlValue
      setText(urlValue)
    }
  }, [urlValue])
  useEffect(() => {
    const next = text.trim().slice(0, max)
    if (next === committed.current) return undefined
    const t = setTimeout(() => {
      committed.current = next
      commitRef.current(next)
    }, 350)
    return () => clearTimeout(t)
  }, [text, max])
  const flush = useCallback(() => {
    const next = text.trim().slice(0, max)
    if (next === committed.current) return
    committed.current = next
    commitRef.current(next)
  }, [text, max])
  return { text, setText, flush }
}

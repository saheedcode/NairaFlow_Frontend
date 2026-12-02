import { useCallback, useEffect, useRef, useState } from 'react'
import { getTransaction } from '../lib/api/transactions.js'
import { isTerminalStatus } from '../lib/statuses.js'

/**
 * Poll GET transactions/<reference>/ until the backend reports a terminal status.
 * Backoff 2s -> 5s -> 10s. Pauses while the tab is hidden. After ~2 minutes it stops with phase "slow"
 * ("still processing, we will notify you"): this is NEVER treated as a failure. Fetch errors are transient: keep polling.
 *
 * phase: 'idle' | 'polling' | 'terminal' | 'slow'
 * @param {string|null|undefined} reference
 * @param {{ enabled?: boolean, intervals?: number[], giveUpAfterMs?: number, fetcher?: Function, onTerminal?: (tx:any)=>void }} [options]
 */
export function useTransactionPolling(reference, { enabled = true, intervals = [2000, 5000, 10000], giveUpAfterMs = 120000, fetcher = getTransaction, onTerminal } = {}) {
  const [state, setState] = useState({ transaction: null, phase: 'idle', error: null })
  const onTerminalRef = useRef(onTerminal)
  const [runId, setRunId] = useState(0)
  useEffect(() => {
    onTerminalRef.current = onTerminal
  })

  useEffect(() => {
    if (!reference || !enabled) return undefined
    let cancelled = false
    let timer = null
    let step = 0
    const startedAt = Date.now()
    setState((s) => ({ ...s, phase: 'polling', error: null }))

    const onVisibility = () => {
      if (!document.hidden && !timer && !cancelled) tick()
    }
    const wait = () => {
      const delay = intervals[Math.min(step++, intervals.length - 1)]
      timer = setTimeout(() => {
        timer = null
        if (document.hidden) return // resume from the visibilitychange listener
        tick()
      }, delay)
    }
    async function tick() {
      try {
        const tx = await fetcher(reference)
        if (cancelled) return
        if (isTerminalStatus(tx?.status)) {
          setState({ transaction: tx, phase: 'terminal', error: null })
          onTerminalRef.current?.(tx)
          return
        }
        setState({ transaction: tx, phase: 'polling', error: null })
      } catch (error) {
        if (cancelled) return
        setState((s) => ({ ...s, error })) // transient: keep polling, never mark failed
      }
      if (Date.now() - startedAt >= giveUpAfterMs) {
        setState((s) => ({ ...s, phase: 'slow' }))
        return
      }
      wait()
    }

    document.addEventListener('visibilitychange', onVisibility)
    tick()
    return () => {
      cancelled = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference, enabled, runId, giveUpAfterMs, fetcher])

  /** Start polling again (e.g. user taps "Check again" after the "slow" phase). */
  const restart = useCallback(() => setRunId((n) => n + 1), [])

  return { ...state, status: state.transaction?.status ?? null, isTerminal: state.phase === 'terminal', isSlow: state.phase === 'slow', restart }
}

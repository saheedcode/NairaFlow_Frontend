import { useCallback, useEffect, useRef, useState } from 'react'
import { isDefinitiveError, isInProgressError, isUnknownOutcomeError, newIdempotencyKey, stableStringify, unwrapResult } from '../lib/idempotency.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * One Idempotency-Key per form intent.
 *  - The key is created on the first submit and REUSED on every retry of the same values
 *    (network error, timeout, 5xx, 409 request_in_progress, manual "Retry").
 *  - It rotates only after a definitive result (success or a final 4xx) or when the submitted values change.
 *  - A network error/timeout is never a failure: status becomes "confirming" and the same key is retried
 *    (the backend replays the original result), then the UI can poll the transaction.
 *
 * `fn(values, { idempotencyKey, withMeta: true })` must call the API and return its result.
 * `submit(values)` never throws: it resolves { ok, data?, error?, replayed?, confirming? }.
 *
 * @param {(values:any, opts:{idempotencyKey:string, withMeta:true}) => Promise<any>} fn
 * @param {{ maxInProgressRetries?: number, maxConfirmRetries?: number, baseDelayMs?: number }} [options]
 */
export function useIdempotentSubmit(fn, { maxInProgressRetries = 4, maxConfirmRetries = 3, baseDelayMs = 500 } = {}) {
  const fnRef = useRef(fn)
  const keyRef = useRef(null) // { key, fingerprint }
  const inFlight = useRef(null)
  const mounted = useRef(true)
  const [state, setState] = useState({ status: 'idle', result: null, error: null, replayed: false })

  useEffect(() => {
    fnRef.current = fn
  })
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const set = useCallback((next) => {
    if (mounted.current) setState((s) => ({ ...s, ...next }))
  }, [])

  const submit = useCallback(
    (values) => {
      if (inFlight.current) return inFlight.current // double-click / double-Enter protection
      const fingerprint = stableStringify(values)
      if (!keyRef.current || keyRef.current.fingerprint !== fingerprint) {
        keyRef.current = { key: newIdempotencyKey(), fingerprint } // new intent, or the user edited a field
      }
      const { key } = keyRef.current
      set({ status: 'submitting', error: null, result: null, replayed: false })

      const run = (async () => {
        let inProgressTries = 0
        let confirmTries = 0
        for (;;) {
          try {
            const { data, replayed } = unwrapResult(await fnRef.current(values, { idempotencyKey: key, withMeta: true }))
            keyRef.current = null // definitive success: the next intent gets a fresh key
            set({ status: 'success', result: data, error: null, replayed })
            return { ok: true, data, replayed }
          } catch (error) {
            if (isInProgressError(error) && inProgressTries < maxInProgressRetries) {
              await sleep(baseDelayMs * 2 ** inProgressTries++)
              continue
            }
            if (isUnknownOutcomeError(error) && confirmTries < maxConfirmRetries) {
              set({ status: 'confirming', error })
              await sleep(baseDelayMs * 2 ** confirmTries++)
              continue
            }
            if (isUnknownOutcomeError(error) || isInProgressError(error)) {
              set({ status: 'confirming', error }) // still unknown: NOT a failure; user/poller can retry with the same key
              return { ok: false, error, confirming: true }
            }
            if (isDefinitiveError(error)) keyRef.current = null
            set({ status: 'error', error })
            return { ok: false, error }
          }
        }
      })().finally(() => {
        inFlight.current = null
      })
      inFlight.current = run
      return run
    },
    [baseDelayMs, maxConfirmRetries, maxInProgressRetries, set]
  )

  /** Back to idle with a FRESH key (e.g. "Send again"). Do not offer this while status is "confirming". */
  const reset = useCallback(() => {
    keyRef.current = null
    set({ status: 'idle', result: null, error: null, replayed: false })
  }, [set])

  return { submit, reset, ...state, isBusy: state.status === 'submitting' || state.status === 'confirming' }
}

import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { useIdempotentSubmit } from './useIdempotentSubmit.js'
import { ApiError } from '../lib/api/errors.js'

const opts = { baseDelayMs: 0 }
const unknown = () => new ApiError({ code: 'network_error', isUnknownOutcome: true })
const inProgress = () => new ApiError({ status: 409, code: 'request_in_progress' })
const definitive = () => new ApiError({ status: 422, code: 'insufficient_funds' })
const keysOf = (fn) => fn.mock.calls.map((c) => c[1].idempotencyKey)

describe('useIdempotentSubmit', () => {
  it('double-click submits once', async () => {
    let release
    const fn = vi.fn(() => new Promise((r) => (release = r)))
    const { result } = renderHook(() => useIdempotentSubmit(fn, opts))
    let a, b
    act(() => {
      a = result.current.submit({ amount: 1 })
      b = result.current.submit({ amount: 1 })
    })
    expect(fn).toHaveBeenCalledTimes(1)
    expect(a).toBe(b)
    expect(result.current.status).toBe('submitting')
    await act(async () => release({ data: { reference: 'R1' }, replayed: false }))
    await waitFor(() => expect(result.current.status).toBe('success'))
    expect(result.current.result).toEqual({ reference: 'R1' })
  })

  it('reuses the SAME key across a network error retry, then rotates after success', async () => {
    const fn = vi.fn().mockRejectedValueOnce(unknown()).mockResolvedValueOnce({ data: { ok: 1 }, replayed: true }).mockResolvedValue({ data: { ok: 2 }, replayed: false })
    const { result } = renderHook(() => useIdempotentSubmit(fn, { baseDelayMs: 0, maxConfirmRetries: 0 }))

    let out
    await act(async () => { out = await result.current.submit({ amount: 5 }) })
    expect(out.confirming).toBe(true)
    expect(result.current.status).toBe('confirming') // NOT "error"

    await act(async () => { out = await result.current.submit({ amount: 5 }) }) // manual retry
    expect(out).toMatchObject({ ok: true, replayed: true })
    expect(result.current.status).toBe('success')

    await act(async () => { await result.current.submit({ amount: 5 }) }) // new intent after success
    const [k1, k2, k3] = keysOf(fn)
    expect(k1).toBe(k2)
    expect(k3).not.toBe(k1)
  })

  it('auto-retries unknown outcomes with the same key (backend replays the original result)', async () => {
    const fn = vi.fn().mockRejectedValueOnce(unknown()).mockRejectedValueOnce(unknown()).mockResolvedValue({ data: { reference: 'R9' }, replayed: true })
    const { result } = renderHook(() => useIdempotentSubmit(fn, opts))
    await act(async () => { await result.current.submit({ a: 1 }) })
    expect(fn).toHaveBeenCalledTimes(3)
    expect(new Set(keysOf(fn)).size).toBe(1)
    expect(result.current.status).toBe('success')
    expect(result.current.replayed).toBe(true)
  })

  it('retries 409 request_in_progress with the same key, then goes to confirming after the limit', async () => {
    const fn = vi.fn().mockRejectedValue(inProgress())
    const { result } = renderHook(() => useIdempotentSubmit(fn, { baseDelayMs: 0, maxInProgressRetries: 2 }))
    await act(async () => { await result.current.submit({ a: 1 }) })
    expect(fn).toHaveBeenCalledTimes(3)
    expect(new Set(keysOf(fn)).size).toBe(1)
    expect(result.current.status).toBe('confirming')
  })

  it('rotates the key after a definitive 4xx so a retry is not a replayed failure', async () => {
    const fn = vi.fn().mockRejectedValueOnce(definitive()).mockResolvedValue({ data: {}, replayed: false })
    const { result } = renderHook(() => useIdempotentSubmit(fn, opts))
    await act(async () => { await result.current.submit({ a: 1 }) })
    expect(result.current.status).toBe('error')
    await act(async () => { await result.current.submit({ a: 1 }) })
    const [k1, k2] = keysOf(fn)
    expect(k1).not.toBe(k2)
  })

  it('rotates the key when the form values change, keeps it when they do not', async () => {
    const fn = vi.fn().mockRejectedValue(unknown())
    const { result } = renderHook(() => useIdempotentSubmit(fn, { baseDelayMs: 0, maxConfirmRetries: 0 }))
    await act(async () => { await result.current.submit({ amount: 1, note: 'a' }) })
    await act(async () => { await result.current.submit({ note: 'a', amount: 1 }) }) // same values, different key order
    await act(async () => { await result.current.submit({ amount: 2, note: 'a' }) }) // edited
    const [k1, k2, k3] = keysOf(fn)
    expect(k1).toBe(k2)
    expect(k3).not.toBe(k1)
  })

  it('reset() returns to idle with a fresh key', async () => {
    const fn = vi.fn().mockResolvedValue({ data: {}, replayed: false })
    const { result } = renderHook(() => useIdempotentSubmit(fn, opts))
    await act(async () => { await result.current.submit({ a: 1 }) })
    act(() => result.current.reset())
    expect(result.current.status).toBe('idle')
    await act(async () => { await result.current.submit({ a: 1 }) })
    expect(new Set(keysOf(fn)).size).toBe(2)
  })

  it('treats a plain (non-meta) response as success', async () => {
    const fn = vi.fn().mockResolvedValue({ reference: 'R2' })
    const { result } = renderHook(() => useIdempotentSubmit(fn, opts))
    await act(async () => { await result.current.submit({}) })
    expect(result.current.result).toEqual({ reference: 'R2' })
  })
})

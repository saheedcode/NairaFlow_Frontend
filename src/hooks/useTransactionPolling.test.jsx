import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useTransactionPolling } from './useTransactionPolling.js'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const flush = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('useTransactionPolling', () => {
  it('backs off 2s -> 5s -> 10s and stops at a terminal status', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ status: 'processing' })
      .mockResolvedValueOnce({ status: 'processing' })
      .mockResolvedValueOnce({ status: 'processing' })
      .mockResolvedValueOnce({ status: 'successful' })
    const onTerminal = vi.fn()
    const { result } = renderHook(() => useTransactionPolling('R1', { fetcher, onTerminal }))
    await flush(0)
    expect(fetcher).toHaveBeenCalledTimes(1)
    await flush(1999); expect(fetcher).toHaveBeenCalledTimes(1)
    await flush(1); expect(fetcher).toHaveBeenCalledTimes(2)
    await flush(4999); expect(fetcher).toHaveBeenCalledTimes(2)
    await flush(1); expect(fetcher).toHaveBeenCalledTimes(3)
    await flush(10000); expect(fetcher).toHaveBeenCalledTimes(4)
    expect(result.current.phase).toBe('terminal')
    expect(result.current.status).toBe('successful')
    expect(onTerminal).toHaveBeenCalledTimes(1)
    await flush(60000)
    expect(fetcher).toHaveBeenCalledTimes(4) // stopped
  })

  it.each(['failed', 'reversed'])('stops on %s', async (status) => {
    const fetcher = vi.fn().mockResolvedValue({ status })
    const { result } = renderHook(() => useTransactionPolling('R1', { fetcher }))
    await flush(0)
    expect(result.current.isTerminal).toBe(true)
    expect(result.current.status).toBe(status)
  })

  it('after ~2 minutes goes to "slow" and NEVER marks the transaction failed', async () => {
    const fetcher = vi.fn().mockResolvedValue({ status: 'processing' })
    const { result } = renderHook(() => useTransactionPolling('R1', { fetcher, giveUpAfterMs: 30000 }))
    await flush(0)
    await flush(60000)
    expect(result.current.phase).toBe('slow')
    expect(result.current.isSlow).toBe(true)
    expect(result.current.status).toBe('processing')
    const calls = fetcher.mock.calls.length
    await flush(60000)
    expect(fetcher.mock.calls.length).toBe(calls) // no more auto polling
  })

  it('keeps polling through fetch errors (a timeout is not a failure)', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ status: 'successful' })
    const { result } = renderHook(() => useTransactionPolling('R1', { fetcher }))
    await flush(0)
    expect(result.current.error).toBeTruthy()
    expect(result.current.phase).toBe('polling')
    await flush(2000)
    expect(result.current.status).toBe('successful')
  })

  it('pauses while the tab is hidden and resumes when visible', async () => {
    const fetcher = vi.fn().mockResolvedValue({ status: 'processing' })
    renderHook(() => useTransactionPolling('R1', { fetcher }))
    await flush(0)
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    await flush(2000)
    await flush(20000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(0) })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('does nothing without a reference or when disabled', async () => {
    const fetcher = vi.fn()
    renderHook(() => useTransactionPolling(null, { fetcher }))
    renderHook(() => useTransactionPolling('R1', { fetcher, enabled: false }))
    await flush(5000)
    expect(fetcher).not.toHaveBeenCalled()
  })
})

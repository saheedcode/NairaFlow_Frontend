import { afterEach, describe, expect, it, vi } from 'vitest'
import { isServiceUnavailable, noteResponseStatus, resetServiceStatus, subscribeServiceStatus } from './serviceStatus.js'

afterEach(() => {
  resetServiceStatus()
  vi.useRealTimers()
})

describe('service status (503 tracking)', () => {
  it('raises on 503 and clears when the SAME endpoint succeeds again', () => {
    noteResponseStatus(503, 'http://x/api/v1/wallet/?a=1')
    expect(isServiceUnavailable()).toBe(true)
    noteResponseStatus(200, 'http://x/api/v1/wallet/')
    expect(isServiceUnavailable()).toBe(false)
  })

  it('an unrelated endpoint succeeding does not hide a partial outage', () => {
    noteResponseStatus(503, 'http://x/api/v1/banks/health/')
    noteResponseStatus(200, 'http://x/api/v1/kyc/status/')
    expect(isServiceUnavailable()).toBe(true)
  })

  it('other errors (4xx, 500, network) do not raise the banner', () => {
    noteResponseStatus(500, 'http://x/api/v1/wallet/')
    noteResponseStatus(404, 'http://x/api/v1/wallet/')
    noteResponseStatus(0, 'http://x/api/v1/wallet/')
    expect(isServiceUnavailable()).toBe(false)
  })

  it('expires on its own so a one-off failed write cannot pin the banner', () => {
    vi.useFakeTimers()
    noteResponseStatus(503, 'http://x/api/v1/transfers/')
    expect(isServiceUnavailable()).toBe(true)
    vi.advanceTimersByTime(121_000)
    expect(isServiceUnavailable()).toBe(false)
  })

  it('notifies subscribers only when the state actually changes', () => {
    const spy = vi.fn()
    const off = subscribeServiceStatus(spy)
    noteResponseStatus(503, '/a')
    noteResponseStatus(503, '/b') // still down: no change
    noteResponseStatus(200, '/a') // /b still down
    noteResponseStatus(200, '/b')
    off()
    expect(spy).toHaveBeenCalledTimes(2)
  })
})

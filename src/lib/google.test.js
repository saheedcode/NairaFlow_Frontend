import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('loadGoogleIdentity', () => {
  beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); delete window.google })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  it('rejects when the script never loads, and allows a later retry', async () => {
    const { loadGoogleIdentity } = await import('./google.js')
    const first = loadGoogleIdentity()
    const assertion = expect(first).rejects.toThrow('gis timeout')
    await vi.advanceTimersByTimeAsync(10000)
    await assertion
    expect(document.head.querySelector('script[src*="accounts.google.com/gsi/client"]')).toBeNull()
    window.google = { accounts: { id: { ok: true } } }
    await expect(loadGoogleIdentity()).resolves.toEqual({ ok: true })
  })

  it('rejects when the script errors (blocked)', async () => {
    const { loadGoogleIdentity } = await import('./google.js')
    const p = loadGoogleIdentity()
    const assertion = expect(p).rejects.toThrow('gis blocked')
    document.head.querySelector('script[src*="accounts.google.com/gsi/client"]').onerror()
    await assertion
  })
})

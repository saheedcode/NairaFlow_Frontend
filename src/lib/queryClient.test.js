// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createQueryClient, invalidateAfterMoneyAction, shouldRetry } from './queryClient.js'
import { keys } from './queryKeys.js'

describe('query client', () => {
  it('does not retry final 4xx, retries other failures twice', () => {
    expect(shouldRetry(0, { status: 404 })).toBe(false)
    expect(shouldRetry(0, { status: 422 })).toBe(false)
    expect(shouldRetry(0, { status: 429 })).toBe(true)
    expect(shouldRetry(0, { status: 503 })).toBe(true)
    expect(shouldRetry(2, { status: 503 })).toBe(false)
    expect(shouldRetry(0, { name: 'AbortError' })).toBe(false)
  })
  it('has no refetch storms by default and never auto-retries mutations', () => {
    const d = createQueryClient().getDefaultOptions()
    expect(d.queries.staleTime).toBeGreaterThan(0)
    expect(d.queries.refetchOnWindowFocus).toBe(false)
    expect(d.mutations.retry).toBe(false)
  })
  it('invalidateAfterMoneyAction refreshes wallet, transactions, kyc and notifications', async () => {
    const qc = { invalidateQueries: vi.fn().mockResolvedValue() }
    await invalidateAfterMoneyAction(qc)
    const called = qc.invalidateQueries.mock.calls.map((c) => c[0].queryKey)
    expect(called).toEqual([keys.wallet(), ['nf', 'transactions'], keys.kyc(), ['nf', 'notifications']])
  })
})

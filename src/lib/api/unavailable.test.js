import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './errors.js'
import { notAvailable } from './unavailable.js'
import * as auth from './auth.js'
import * as bills from './bills.js'
import * as admin from './admin.js'

describe('notAvailable stubs', () => {
  afterEach(() => vi.restoreAllMocks())

  it('reject with a 501 not_implemented ApiError and never call the network', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(notAvailable('Thing')()).rejects.toMatchObject({ status: 501, code: 'not_implemented' })
    await expect(notAvailable('Thing')()).rejects.toBeInstanceOf(ApiError)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('cover removed endpoints in the api modules', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    for (const fn of [
      auth.updateProfile,
      auth.changePassword,
      bills.payBill,
      admin.listAuditLogs,
      admin.earningsSeries,
    ]) {
      await expect(fn({})).rejects.toMatchObject({ code: 'not_implemented' })
    }
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

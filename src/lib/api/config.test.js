import { afterEach, describe, expect, it, vi } from 'vitest'
import { configureClient, get } from './client.js'

describe('client with an invalid API configuration', () => {
  afterEach(() => {
    configureClient({ baseUrl: 'http://localhost:5173/api/v1' })
    vi.restoreAllMocks()
  })

  it('refuses to send any request when there is no api base (never falls back to localhost)', async () => {
    configureClient({ baseUrl: '' })
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(get('wallet/')).rejects.toMatchObject({ code: 'config_error' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import { configureClient } from './index.js'
import { checkHealth, checkService, getApiOrigin } from './health.js'

beforeEach(() => configureClient({ baseUrl: 'http://api.test/api/v1' }))

describe('health helper', () => {
  it('derives the origin without /api/v1', () => {
    expect(getApiOrigin()).toBe('http://api.test')
  })

  it('hits the origin path, never /api/v1, with no auth header', async () => {
    const seen = []
    server.use(
      http.get('http://api.test/healthz/', ({ request }) => {
        seen.push(['healthz', request.url, request.headers.get('authorization')])
        return HttpResponse.json({ status: 'ok' })
      }),
      http.get('http://api.test/readyz/', ({ request }) => {
        seen.push(['readyz', request.url, request.headers.get('authorization')])
        return HttpResponse.json({ status: 'ok' })
      }),
    )
    expect(await checkHealth('healthz')).toEqual({ ok: true, status: 200 })
    expect(await checkHealth('readyz')).toEqual({ ok: true, status: 200 })
    expect(seen.map((s) => s[1])).toEqual(['http://api.test/healthz/', 'http://api.test/readyz/'])
    expect(seen.every((s) => s[1].indexOf('/api/v1') === -1 && s[2] === null)).toBe(true)
  })

  it('reports not ready on 503 and unreachable as status 0, never throwing', async () => {
    server.use(http.get('http://api.test/readyz/', () => new HttpResponse(null, { status: 503 })), http.get('http://api.test/healthz/', () => HttpResponse.error()))
    expect(await checkHealth('readyz')).toEqual({ ok: false, status: 503 })
    expect(await checkHealth('healthz')).toEqual({ ok: false, status: 0 })
    expect(await checkService()).toEqual({ live: false, ready: false })
  })

  it('returns not-ok without a request when the client has no base URL', async () => {
    configureClient({ baseUrl: '' })
    expect(await checkHealth()).toEqual({ ok: false, status: 0 })
  })
})

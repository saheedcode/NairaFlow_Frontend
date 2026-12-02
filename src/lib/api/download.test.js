// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import { ApiError, clearSession, configureClient, download, filenameFromDisposition, tokenStore } from './index.js'

const BASE = 'http://localhost:5173/api/v1'
const URL_ = `${BASE}/wallet/statement/`
const bytes = async (blob) => Array.from(new Uint8Array(await blob.arrayBuffer()))
const CSV_BYTES = () => Array.from(new TextEncoder().encode(CSV))
const CSV = '\ufeffDate,Description,Amount\r\n2026-01-02,"=HYPERLINK(""x"")",100.00\r\n'

beforeEach(() => {
  clearSession()
  configureClient({ baseUrl: BASE, retryBaseMs: 0 })
  tokenStore.set({ access: 'a1', refresh: 'r1' })
})

const csvResponse = (disposition = 'attachment; filename="statement_2026-01-01_2026-01-31.csv"') =>
  new HttpResponse(CSV, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', ...(disposition ? { 'Content-Disposition': disposition } : {}) },
  })

describe('download', () => {
  it('returns the CSV blob untouched with the server filename, authenticated and with the right query', async () => {
    let seen
    server.use(
      http.get(URL_, ({ request }) => {
        seen = { search: new URL(request.url).search, auth: request.headers.get('authorization'), accept: request.headers.get('accept') }
        return csvResponse()
      })
    )
    const { blob, filename } = await download(
      'wallet/statement/',
      { date_from: '2026-01-01', date_to: '2026-01-31', export: 'csv' },
      { fallbackName: 'statement.csv' }
    )
    expect(seen).toEqual({ search: '?date_from=2026-01-01&date_to=2026-01-31&export=csv', auth: 'Bearer a1', accept: '*/*' })
    expect(filename).toBe('statement_2026-01-01_2026-01-31.csv')
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.type).toContain('text/csv')
    // Byte-for-byte (Blob.text() would strip the BOM): the BOM, CRLF line endings and the formula cell are what the server sent.
    expect(await bytes(blob)).toEqual(CSV_BYTES())
  })

  it('uses the fallback name when the header is missing (e.g. not exposed by CORS)', async () => {
    server.use(http.get(URL_, () => csvResponse(null)))
    const { filename } = await download('wallet/statement/', { export: 'csv' }, { fallbackName: 'statement.csv' })
    expect(filename).toBe('statement.csv')
  })

  it('is refresh-aware: a 401 refreshes once and the download is retried', async () => {
    let refreshes = 0
    server.use(
      http.get(URL_, ({ request }) =>
        request.headers.get('authorization') === 'Bearer a2' ? csvResponse() : HttpResponse.json({ detail: 'expired' }, { status: 401 })
      ),
      http.post(`${BASE}/auth/refresh/`, () => {
        refreshes++
        return HttpResponse.json({ access: 'a2', refresh: 'r2' })
      })
    )
    const { blob } = await download('wallet/statement/', { export: 'csv' })
    expect(refreshes).toBe(1)
    expect(await bytes(blob)).toEqual(CSV_BYTES())
    expect(tokenStore.get()).toEqual({ access: 'a2', refresh: 'r2' })
  })

  it('maps backend validation errors to ApiError fields instead of returning a blob', async () => {
    server.use(http.get(URL_, () => HttpResponse.json({ date_to: ['Statement span must be less than 365 days.'] }, { status: 400 })))
    const err = await download('wallet/statement/', { export: 'csv' }).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 400, fields: { date_to: 'Statement span must be less than 365 days.' } })
  })

  it('does not retry a failed download automatically', async () => {
    let calls = 0
    server.use(
      http.get(URL_, () => {
        calls++
        return HttpResponse.json({}, { status: 503 })
      })
    )
    await expect(download('wallet/statement/', { export: 'csv' })).rejects.toMatchObject({ status: 503 })
    expect(calls).toBe(1)
  })
})

describe('filenameFromDisposition', () => {
  it.each([
    ['attachment; filename="a.csv"', 'a.csv'],
    ['attachment; filename=a.csv', 'a.csv'],
    ["attachment; filename*=UTF-8''stmt%20jan.csv", 'stmt jan.csv'],
    ['attachment; filename="old.csv"; filename*=UTF-8\'\'new.csv', 'new.csv'],
    ['attachment; filename="../../etc/passwd"', 'passwd'],
    ['attachment; filename="C:\\\\Windows\\\\evil.csv"', 'evil.csv'],
    ['attachment; filename="a<b>:c|d?.csv"', 'abcd.csv'],
    ['attachment; filename=".."', null],
    ['attachment', null],
    [null, null],
    ['', null],
  ])('%s -> %s', (header, expected) => {
    expect(filenameFromDisposition(header)).toBe(expected)
  })
})

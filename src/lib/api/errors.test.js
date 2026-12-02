// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../test/server.js'
import { ApiError, cleanText, isUnknownOutcomeFor, normalizeFields, parseErrorBody, parseRetryAfter, retryAfterFromText } from './errors.js'
import { clearSession, configureClient, get, post } from './index.js'
import { getErrorMessage } from '../errorMessages.js'

describe('parseErrorBody: DRF shapes', () => {
  it('{ detail }', () => {
    expect(parseErrorBody({ detail: 'Insufficient balance.' }, 400)).toMatchObject({ serverMessage: 'Insufficient balance.', fields: {}, code: 'validation_error' })
  })

  it('{ detail, code } keeps the code', () => {
    expect(parseErrorBody({ detail: 'Token is invalid or expired', code: 'token_not_valid', messages: [{ message: 'x' }] }, 401)).toMatchObject({
      code: 'token_not_valid',
      serverMessage: 'Token is invalid or expired',
    })
  })

  it('{ field: [msgs] } -> first message per field, code validation_error', () => {
    const r = parseErrorBody({ email: ['Already used.', 'second'], password: 'Too short.' }, 400)
    expect(r.fields).toEqual({ email: 'Already used.', password: 'Too short.' })
    expect(r.code).toBe('validation_error')
  })

  it('{ non_field_errors } is a form-level message, not a field', () => {
    const r = parseErrorBody({ non_field_errors: ['Passwords do not match.'] }, 400)
    expect(r.fields).toEqual({})
    expect(r.serverMessage).toBe('Passwords do not match.')
  })

  it('arrays of strings', () => {
    expect(parseErrorBody(['Something is off.', 'again'], 400).serverMessage).toBe('Something is off.')
  })

  it('nested field errors use dotted paths and also fill the parent key', () => {
    const r = parseErrorBody({ profile: { phone: ['Invalid phone.'] }, items: [{}, { name: ['Required.'] }] }, 400)
    expect(r.fields['profile.phone']).toBe('Invalid phone.')
    expect(r.fields.profile).toBe('Invalid phone.')
    expect(r.fields['items.1.name']).toBe('Required.')
  })

  it('mixed fields and detail', () => {
    const r = parseErrorBody({ detail: 'Invalid input.', amount_kobo: ['Must be positive.'] }, 400)
    expect(r.serverMessage).toBe('Invalid input.')
    expect(r.fields).toEqual({ amount_kobo: 'Must be positive.' })
  })

  it('empty / null / non-object bodies fall back to the status code', () => {
    expect(parseErrorBody(null, 404)).toMatchObject({ code: 'not_found', serverMessage: '', fields: {} })
    expect(parseErrorBody(undefined, 502).code).toBe('server_error')
    expect(parseErrorBody(42, 400).fields).toEqual({})
  })

  it('HTML-looking text is dropped and never becomes a message', () => {
    expect(parseErrorBody('<!DOCTYPE html><html><body>Bad gateway</body></html>', 502).serverMessage).toBe('')
    expect(parseErrorBody({ detail: '<html><body>Boom</body></html>' }, 500).serverMessage).toBe('')
  })

  it('legacy envelope fixtures still parse', () => {
    expect(parseErrorBody({ error: { code: 'wallet_frozen', message: 'Frozen', fields: { a: ['b'] } } }, 403)).toMatchObject({
      code: 'wallet_frozen',
      serverMessage: 'Frozen',
      fields: { a: 'b' },
    })
  })
})

describe('text safety and helpers', () => {
  it('cleanText strips control characters, bounds length and rejects markup pages', () => {
    expect(cleanText('a\u0000b\n\tc')).toBe('a b c')
    expect(cleanText('x'.repeat(1000)).length).toBeLessThanOrEqual(300)
    expect(cleanText('<script>alert(1)</script>')).toBe('')
    expect(cleanText(5)).toBe('')
  })

  it('normalizeFields ignores non-field keys and non-objects', () => {
    expect(normalizeFields({ detail: 'x', code: 'y', non_field_errors: ['z'], a: ['ok'] })).toEqual({ a: 'ok' })
    expect(normalizeFields(['a'])).toEqual({})
    expect(normalizeFields(null)).toEqual({})
  })

  it('parseRetryAfter: seconds, HTTP date, invalid', () => {
    expect(parseRetryAfter('42')).toBe(42)
    expect(parseRetryAfter('0')).toBe(0)
    expect(parseRetryAfter('Wed, 21 Oct 2026 07:28:30 GMT', Date.parse('Wed, 21 Oct 2026 07:28:00 GMT'))).toBe(30)
    expect(parseRetryAfter('soon')).toBeNull()
    expect(parseRetryAfter(null)).toBeNull()
  })

  it('retryAfterFromText reads the DRF throttle sentence', () => {
    expect(retryAfterFromText('Request was throttled. Expected available in 37 seconds.')).toBe(37)
    expect(retryAfterFromText('nothing')).toBeNull()
  })
})

describe('unknown-outcome semantics', () => {
  it('only non-GET writes can be unknown', () => {
    expect(isUnknownOutcomeFor({ method: 'POST', code: 'timeout' })).toBe(true)
    expect(isUnknownOutcomeFor({ method: 'POST', code: 'network_error' })).toBe(true)
    expect(isUnknownOutcomeFor({ method: 'POST', status: 502 })).toBe(true)
    expect(isUnknownOutcomeFor({ method: 'PATCH', status: 504 })).toBe(true)
    expect(isUnknownOutcomeFor({ method: 'GET', status: 504 })).toBe(false)
    expect(isUnknownOutcomeFor({ method: 'GET', code: 'timeout' })).toBe(false)
    expect(isUnknownOutcomeFor({ method: 'POST', status: 400 })).toBe(false)
    expect(isUnknownOutcomeFor({ method: 'POST', status: 500 })).toBe(false)
  })

  it('an unknown outcome says "could not confirm", never "failed"', () => {
    const e = new ApiError({ status: 504, code: 'server_error', isUnknownOutcome: true })
    expect(e.message).toMatch(/could not confirm/i)
    expect(e.message).not.toMatch(/fail/i)
  })
})

describe('friendly messages', () => {
  const cases = [
    [{ status: 400, code: 'validation_error' }, /check the highlighted fields/i],
    [{ status: 401, code: 'unauthorized' }, /sign in again/i],
    [{ status: 401, code: 'token_not_valid', serverMessage: 'Given token not valid for any token type' }, /sign in again/i],
    [{ status: 403, code: 'forbidden' }, /permission/i],
    [{ status: 404, code: 'not_found' }, /couldn't find/i],
    [{ status: 404, code: 'weird', serverMessage: 'Not found.' }, /couldn't find/i],
    [{ status: 409, code: 'conflict' }, /conflicts/i],
    [{ status: 429, code: 'rate_limited', retryAfter: 30 }, /wait 30 seconds/i],
    [{ status: 429, code: 'rate_limited', retryAfter: 1 }, /wait 1 second /i],
    [{ status: 429, code: 'rate_limited' }, /wait a moment/i],
    [{ status: 500, code: 'server_error', serverMessage: 'Traceback (most recent call last)' }, /something went wrong on our side/i],
    [{ status: 503, code: 'server_error' }, /temporarily unavailable/i],
    [{ status: 0, code: 'offline' }, /offline/i],
    [{ status: 0, code: 'timeout' }, /taking longer/i],
    [{ status: 0, code: 'network_error' }, /couldn't reach/i],
  ]
  it.each(cases)('%j', (err, re) => {
    expect(getErrorMessage(err)).toMatch(re)
  })

  it('5xx never shows server text and appends the request id', () => {
    const m = getErrorMessage({ status: 500, code: 'server_error', serverMessage: 'secret stack', requestId: 'req-9' })
    expect(m).not.toContain('secret')
    expect(m).toContain('req-9')
  })

  it('an unknown 4xx code with specific backend text shows that text', () => {
    expect(getErrorMessage({ status: 400, code: 'amount_too_small', serverMessage: 'Minimum is ₦100.' })).toBe('Minimum is ₦100.')
  })
})

describe('through the client (MSW)', () => {
  const BASE = 'http://localhost:5173/api/v1'
  beforeEach(() => {
    clearSession()
    configureClient({ baseUrl: BASE, retryBaseMs: 0, timeoutMs: 15_000, getCurrentPath: () => '/' })
  })

  it('400 field errors become error.fields', async () => {
    server.use(http.post(`${BASE}/auth/register/`, () => HttpResponse.json({ email: ['user with this email already exists.'] }, { status: 400 })))
    const err = await post('auth/register/', {}, { auth: false }).catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.fields).toEqual({ email: 'user with this email already exists.' })
    expect(err.code).toBe('validation_error')
  })

  it('429 uses the Retry-After header', async () => {
    server.use(http.post(`${BASE}/auth/login/`, () => HttpResponse.json({ detail: 'Request was throttled.' }, { status: 429, headers: { 'Retry-After': '42' } })))
    const err = await post('auth/login/', {}, { auth: false }).catch((e) => e)
    expect(err.retryAfter).toBe(42)
    expect(err.message).toContain('42 seconds')
  })

  it('429 without the header falls back to the DRF sentence', async () => {
    server.use(http.post(`${BASE}/auth/login/`, () => HttpResponse.json({ detail: 'Request was throttled. Expected available in 12 seconds.' }, { status: 429 })))
    const err = await post('auth/login/', {}, { auth: false }).catch((e) => e)
    expect(err.retryAfter).toBe(12)
  })

  it('an HTML error page is never leaked', async () => {
    server.use(http.get(`${BASE}/wallet/`, () => new HttpResponse('<!DOCTYPE html><html><body>Server Error (500)</body></html>', { status: 500, headers: { 'Content-Type': 'text/html' } })))
    const err = await get('wallet/', { retries: 0 }).catch((e) => e)
    expect(err.serverMessage).toBe('')
    expect(err.message).not.toMatch(/<|DOCTYPE|Server Error \(500\)/)
  })

  it('502 on a POST is an unknown outcome; on a GET it is not', async () => {
    server.use(http.post(`${BASE}/wallet/withdrawals/`, () => new HttpResponse(null, { status: 502 })), http.get(`${BASE}/wallet/`, () => new HttpResponse(null, { status: 502 })))
    const w = await post('wallet/withdrawals/', {}, { idempotencyKey: 'key-12345678' }).catch((e) => e)
    expect(w.isUnknownOutcome).toBe(true)
    const r = await get('wallet/', { retries: 0 }).catch((e) => e)
    expect(r.isUnknownOutcome).toBe(false)
  })
})

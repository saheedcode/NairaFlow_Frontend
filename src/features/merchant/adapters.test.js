import { describe, expect, it } from 'vitest'
import { ApiError } from '../../lib/api/errors.js'
import {
  EMPTY_STORE_FORM, addressLine, isMissingEndpoint, mapStoreServerErrors, newIncomingSince, normalizeIncoming, normalizeIncomingItem,
  normalizeMerchantSummary, normalizeStore, normalizeStores, storeBody, storeErrors, storeToForm,
} from './adapters.js'

describe('normalizeMerchantSummary', () => {
  it('reads integer kobo and the payment count', () => {
    expect(normalizeMerchantSummary({ today_total_kobo: 12500000, today_count: 7, updated_at: '2026-11-30T10:00:00Z' })).toEqual({ todayTotalKobo: 12500000, todayCount: 7, asOf: '2026-11-30T10:00:00Z' })
  })
  it('a figure the backend did not send (or sent as a float) is null, never a made-up zero', () => {
    expect(normalizeMerchantSummary({})).toEqual({ todayTotalKobo: null, todayCount: null, asOf: null })
    expect(normalizeMerchantSummary({ today_total_kobo: 12.5 }).todayTotalKobo).toBeNull()
    expect(normalizeMerchantSummary({ today_total_kobo: '300' }).todayTotalKobo).toBe(300)
  })
  it('non-objects give null', () => {
    expect(normalizeMerchantSummary(null)).toBeNull()
    expect(normalizeMerchantSummary([])).toBeNull()
  })
})

describe('normalizeIncomingItem', () => {
  const raw = { id: 'in-1', reference: 'NF-1', amount_kobo: 500000, sender_name: ' Chidi Okeke ', store: { id: 's1', name: 'Bodija Branch' }, created_at: '2026-11-30T09:30:00Z', status: 'successful' }
  it('maps the fields and flags a backend-successful row as confirmed', () => {
    expect(normalizeIncomingItem(raw)).toMatchObject({ key: 'in-1', reference: 'NF-1', amountKobo: 500000, senderName: 'Chidi Okeke', storeId: 's1', storeName: 'Bodija Branch', confirmed: true })
  })
  it('only the backend can confirm: processing, pending or a missing status are NOT confirmed', () => {
    for (const status of ['processing', 'pending', 'failed', '']) expect(normalizeIncomingItem({ ...raw, status }).confirmed).toBe(false)
    expect(normalizeIncomingItem({ ...raw, status: undefined }).confirmed).toBe(false)
  })
  it('accepts the sender as a string or an object', () => {
    expect(normalizeIncomingItem({ ...raw, sender_name: undefined, sender: 'Tola Ade' }).senderName).toBe('Tola Ade')
    expect(normalizeIncomingItem({ ...raw, sender_name: undefined, sender: { full_name: 'Bola Sade' } }).senderName).toBe('Bola Sade')
  })
  it('drops rows with no id or reference', () => {
    expect(normalizeIncomingItem({ amount_kobo: 1 })).toBeNull()
    expect(normalizeIncomingItem('x')).toBeNull()
  })
})

describe('normalizeIncoming / newIncomingSince', () => {
  it('reads bare arrays and { results }, and shows a row once even if pages overlap', () => {
    expect(normalizeIncoming([{ id: 'a', amount_kobo: 1 }]).map((r) => r.key)).toEqual(['a'])
    expect(normalizeIncoming({ results: [{ id: 'a' }, { id: 'a' }, { id: 'b' }] }).map((r) => r.key)).toEqual(['a', 'b'])
    expect(normalizeIncoming(undefined)).toEqual([])
  })
  it('the first load announces nothing; later loads announce only unseen rows', () => {
    const rows = normalizeIncoming({ results: [{ id: 'a' }, { id: 'b' }] })
    expect(newIncomingSince(null, rows)).toEqual([])
    expect(newIncomingSince(new Set(['a']), rows).map((r) => r.key)).toEqual(['b'])
  })
})

describe('stores', () => {
  const raw = { id: 's1', name: 'Bodija Branch', address: '12 Ring Road', city: 'Ibadan', state: 'Oyo', phone: '+2348031234567', status: 'active', created_at: '2026-11-01T08:00:00Z' }
  it('normalizes a store and builds its address line', () => {
    const s = normalizeStore(raw)
    expect(s).toMatchObject({ id: 's1', name: 'Bodija Branch', active: true, phone: '+2348031234567' })
    expect(addressLine(s)).toBe('12 Ring Road, Ibadan, Oyo')
  })
  it('inactive is recognised from status or flags; unknown means active only when the backend does not say otherwise', () => {
    expect(normalizeStore({ ...raw, status: 'inactive' }).active).toBe(false)
    expect(normalizeStore({ ...raw, status: undefined, is_active: false }).active).toBe(false)
    expect(normalizeStore({ ...raw, status: undefined }).active).toBe(true)
  })
  it('drops stores without an id or a name and de-duplicates by id', () => {
    expect(normalizeStore({ name: 'x' })).toBeNull()
    expect(normalizeStore({ id: '1' })).toBeNull()
    expect(normalizeStores({ results: [raw, raw, { ...raw, id: 's2' }] }).map((s) => s.id)).toEqual(['s1', 's2'])
  })
})

describe('store form', () => {
  const ok = { name: 'Bodija Branch', address: '12 Ring Road', city: 'Ibadan', state: 'Oyo', phone: '', active: true }
  it('a complete form is valid; phone is optional', () => {
    expect(storeErrors(ok)).toEqual({})
  })
  it('requires name, address, city and state', () => {
    expect(Object.keys(storeErrors(EMPTY_STORE_FORM)).sort()).toEqual(['address', 'city', 'name', 'state'])
  })
  it('rejects a one-letter or over-long name and a bad phone number', () => {
    expect(storeErrors({ ...ok, name: 'A' }).name).toMatch(/too short/i)
    expect(storeErrors({ ...ok, name: 'x'.repeat(81) }).name).toMatch(/80/)
    expect(storeErrors({ ...ok, phone: '12345' }).phone).toMatch(/valid Nigerian/i)
    expect(storeErrors({ ...ok, phone: '0803 123 4567' }).phone).toBeUndefined()
  })
  it('the body is trimmed, the phone is E.164, an empty phone is omitted and status is sent only when editing', () => {
    expect(storeBody({ ...ok, name: '  Bodija  ', phone: '08031234567' })).toEqual({ name: 'Bodija', address: '12 Ring Road', city: 'Ibadan', state: 'Oyo', phone: '+2348031234567' })
    expect(storeBody(ok)).not.toHaveProperty('phone')
    expect(storeBody(ok)).not.toHaveProperty('status')
    expect(storeBody({ ...ok, active: false }, { editing: true }).status).toBe('inactive')
    expect(storeBody(ok, { editing: true }).status).toBe('active')
  })
  it('prefills from a store and defaults new stores to active', () => {
    expect(storeToForm(null)).toEqual(EMPTY_STORE_FORM)
    expect(storeToForm({ name: 'A', address: 'b', city: 'c', state: 'd', phone: '', active: false }).active).toBe(false)
  })
})

describe('mapStoreServerErrors', () => {
  it('puts known fields on their inputs and keeps unknown ones so nothing is silently dropped', () => {
    const err = new ApiError({ status: 400, code: 'validation_error', fields: { name: 'Already exists.', phone_number: 'Bad number.', tax_id: 'Invalid.' } })
    const { fieldErrors, extra } = mapStoreServerErrors(err)
    expect(fieldErrors).toEqual({ name: 'Already exists.', phone: 'Bad number.' })
    expect(extra).toEqual(['Invalid.'])
  })
  it('an error without fields maps to nothing', () => {
    expect(mapStoreServerErrors(new ApiError({ status: 500 }))).toEqual({ fieldErrors: {}, extra: [] })
  })
})

describe('isMissingEndpoint', () => {
  it('404 and 501 mean "not on this server"', () => {
    expect(isMissingEndpoint({ status: 404 })).toBe(true)
    expect(isMissingEndpoint({ status: 501 })).toBe(true)
    expect(isMissingEndpoint({ status: 500 })).toBe(false)
    expect(isMissingEndpoint(null)).toBe(false)
  })
})

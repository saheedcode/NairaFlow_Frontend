import { describe, expect, it } from 'vitest'
import { addressErrors, businessErrors, digitsOnly, identityOutcome, idNumberError, maskId, normalizeKycHub, otpError } from './adapters.js'
import { buildUploadForm, checkFile, uploadUrlFrom } from '../../lib/upload.js'

describe('normalizeKycHub', () => {
  it('marks tiers complete / current / locked from the backend tier', () => {
    const hub = normalizeKycHub({ tier: 1, status: 'approved' })
    expect(hub.tiers.map((t) => t.state)).toEqual(['complete', 'current', 'locked'])
    expect(hub.next).toEqual({ tier: 2, step: 'tier-2', rejected: false })
  })
  it('shows a pending submission as review and offers no next step while it is pending', () => {
    const hub = normalizeKycHub({ tier: 2, submissions: { documents: { status: 'under_review', submitted_at: '2026-11-01T10:00:00Z' } } })
    expect(hub.tiers[2].state).toBe('review')
    expect(hub.next).toBeNull()
    expect(hub.underReview.tier).toBe(3)
  })
  it('surfaces a rejection reason and points back to that step', () => {
    const hub = normalizeKycHub({ tier: 2, submissions: { documents: { status: 'rejected', rejection_reason: 'Blurry ID' } } })
    expect(hub.tiers[2]).toMatchObject({ state: 'rejected', submission: { reason: 'Blurry ID' } })
    expect(hub.next).toEqual({ tier: 3, step: 'tier-3', rejected: true })
  })
  it('reads per-tier limits as integer kobo and has no next step at the top tier', () => {
    const hub = normalizeKycHub({ tier: 3, tiers: [{ tier: 2, limits: { daily_limit_kobo: 20000000 } }] })
    expect(hub.tiers[1].dailyLimitKobo).toBe(20000000)
    expect(hub.next).toBeNull()
  })
  it('returns null when the tier is unknown', () => expect(normalizeKycHub({ status: 'x' })).toBeNull())
})

describe('Tier 2 input rules', () => {
  it('requires exactly 11 digits', () => {
    expect(idNumberError('bvn', '')).toMatch(/enter your bvn/i)
    expect(idNumberError('bvn', '1234567890')).toMatch(/11 digits/)
    expect(idNumberError('nin', '123456789012')).toMatch(/11 digits/)
    expect(idNumberError('nin', '12345678901')).toBe('')
  })
  it('keeps digits only, max 11, and masks for display', () => {
    expect(digitsOnly('12a3-4 5678901234')).toBe('12345678901')
    expect(maskId('12345678901')).toBe('•••••••••01')
  })
  it('validates OTP shape', () => {
    expect(otpError('12')).not.toBe('')
    expect(otpError('123456')).toBe('')
  })
  it('maps outcomes and never claims success for unknown statuses', () => {
    expect(identityOutcome({ status: 'otp_required', otp_reference: 'r1' })).toMatchObject({ kind: 'otp', otpReference: 'r1' })
    expect(identityOutcome({ status: 'verified' }).kind).toBe('verified')
    expect(identityOutcome({ status: 'name_mismatch' }).kind).toBe('mismatch')
    expect(identityOutcome({ status: '???' }).kind).toBe('pending')
  })
})

describe('forms', () => {
  it('address needs street, city and state', () => {
    expect(Object.keys(addressErrors({ street: '', city: '', state: '' }))).toEqual(['street', 'city', 'state'])
    expect(addressErrors({ street: '12 Allen Ave', city: 'Ikeja', state: 'Lagos' })).toEqual({})
  })
  it('business form checks CAC, TIN and director id', () => {
    const e = businessErrors({ businessName: '', cacNumber: 'x', tin: '1', directorName: '', directorIdType: 'bvn', directorIdNumber: '123' })
    expect(Object.keys(e)).toEqual(['businessName', 'cacNumber', 'tin', 'directorName', 'directorIdNumber'])
    expect(businessErrors({ businessName: 'Acme Ltd', cacNumber: 'RC123456', tin: '12345678-0001', directorName: 'Ada Obi', directorIdType: 'bvn', directorIdNumber: '12345678901' })).toEqual({})
  })
})

describe('upload helpers', () => {
  const file = (type, size = 1000) => new File([new Uint8Array(size)], 'f', { type })
  it('checks type and size', () => {
    expect(checkFile(file('image/png'))).toBeNull()
    expect(checkFile(file('text/plain'))).toMatch(/unsupported/i)
    expect(checkFile(file('image/png', 6 * 1024 * 1024))).toMatch(/too large/i)
    expect(checkFile(null)).toMatch(/choose/i)
  })
  it('only uploads to https Cloudinary hosts', () => {
    expect(uploadUrlFrom({ cloud_name: 'demo', resource_type: 'image' })).toBe('https://api.cloudinary.com/v1_1/demo/image/upload')
    expect(uploadUrlFrom({ upload_url: 'https://evil.example.com/upload' })).toBeNull()
    expect(uploadUrlFrom({ upload_url: 'http://api.cloudinary.com/x' })).toBeNull()
    expect(uploadUrlFrom({})).toBeNull()
  })
  it('sends the signed fields untouched plus the file', () => {
    const form = buildUploadForm(file('image/png'), { cloud_name: 'demo', api_key: 'k', timestamp: 1, signature: 's', type: 'private', folder: 'kyc' })
    expect([...form.keys()].sort()).toEqual(['api_key', 'file', 'folder', 'signature', 'timestamp', 'type'])
    expect(form.get('type')).toBe('private')
  })
})

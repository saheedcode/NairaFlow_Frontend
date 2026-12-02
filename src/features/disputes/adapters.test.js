import { describe, expect, it } from 'vitest'
import { notificationLink } from '../account/adapters.js'
import {
  DISPUTE_STATUSES, REASONS, buildReportBody, cleanText, disputeFiltersFromParams, disputeStatusLabel, firstOpenDispute, isOpenDispute, mapServerFields,
  normalizeDispute, reasonsFor, reportProblemPath, slaHoursOf, slaText, validateReport,
} from './adapters.js'

describe('paths', () => {
  it('report link carries the (encoded) transaction reference', () => {
    expect(reportProblemPath('NF 1')).toBe('/dashboard/disputes/new?transaction=NF%201')
    expect(reportProblemPath('')).toBe('/dashboard/disputes/new')
  })
  it('a dispute notification opens the dispute', () => {
    expect(notificationLink({ data: { dispute_reference: 'DSP-1' } })).toBe('/dashboard/disputes/DSP-1')
  })
})

describe('statuses', () => {
  it('knows all six, labelled in words', () => {
    expect(DISPUTE_STATUSES.map(disputeStatusLabel)).toEqual(['Logged', 'Inquiry', 'Verified', 'Refunded', 'Escalated', 'Rejected'])
  })
  it('only refunded and rejected are finished; unknown statuses count as open (blocks a duplicate)', () => {
    expect(['logged', 'inquiry', 'verified', 'escalated', 'mystery'].every(isOpenDispute)).toBe(true)
    expect(isOpenDispute('refunded')).toBe(false)
    expect(isOpenDispute('rejected')).toBe(false)
    expect(isOpenDispute('')).toBe(false)
  })
  it('filters from the URL ignore unknown values', () => {
    expect(disputeFiltersFromParams(new URLSearchParams('status=refunded'))).toEqual({ status: 'refunded' })
    expect(disputeFiltersFromParams(new URLSearchParams('status=<script>'))).toEqual({ status: '' })
  })
})

describe('validateReport / buildReportBody', () => {
  it('requires a reason and a real description', () => {
    expect(validateReport({ reason: '', description: '' })).toEqual({ reason: 'Choose what went wrong', description: 'Tell us what happened' })
    expect(validateReport({ reason: 'other', description: 'short' }).description).toMatch(/at least 10/)
    expect(validateReport({ reason: 'bogus', description: 'long enough text' }).reason).toBeTruthy()
    expect(validateReport({ reason: 'other', description: 'x'.repeat(1001) }).description).toMatch(/1000/)
    expect(validateReport({ reason: 'debited_failed', description: 'I was debited but nothing arrived' })).toEqual({})
  })
  it('strips control characters but keeps line breaks, and only sends the attachment id', () => {
    expect(cleanText('  a\u0000b\r\nc\u0007  ')).toBe('ab\nc')
    expect(buildReportBody({ transaction: 'NF-1', reason: 'other', description: ' hello world ', attachmentPublicId: '' })).toEqual({ transaction: 'NF-1', reason: 'other', description: 'hello world' })
    expect(buildReportBody({ transaction: 'NF-1', reason: 'other', description: 'hello world', attachmentPublicId: 'p/1' }).attachment_public_id).toBe('p/1')
  })
  it('suggests the reason that fits the status, first, without removing any', () => {
    expect(reasonsFor({ status: 'failed' })[0].value).toBe('debited_failed')
    expect(reasonsFor({ status: 'processing' })[0].value).toBe('stuck_processing')
    expect(reasonsFor({ status: 'successful' })[0].value).toBe('not_received')
    expect(reasonsFor({ status: 'failed' })).toHaveLength(REASONS.length)
  })
  it('maps server field names onto the form', () => {
    expect(mapServerFields({ description: 'Too short', attachment_public_id: 'bad file' })).toEqual({ description: 'Too short', attachment: 'bad file' })
    expect(mapServerFields(null)).toEqual({})
  })
})

describe('normalizeDispute', () => {
  const RAW = {
    reference: 'DSP-1', status: 'Refunded', reason: 'debited_failed', description: 'Line one\nLine two',
    transaction: { reference: 'NF-1', amount_kobo: 500000 }, created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-21T09:00:00Z',
    refund_transaction: { reference: 'NF-REF-1' }, resolution_note: 'Refunded in full.', sla_hours: 72,
    events: [{ status: 'verified', created_at: '2026-11-20T12:00:00Z' }, { status: 'logged', created_at: '2026-11-20T10:00:00Z' }],
    messages: [{ id: 1, author_role: 'support', body: 'We are checking.', created_at: '2026-11-20T11:00:00Z' }, { id: 2, body: '   ' }],
  }
  it('reads the backend fields', () => {
    const d = normalizeDispute(RAW)
    expect(d).toMatchObject({ reference: 'DSP-1', status: 'refunded', open: false, transactionReference: 'NF-1', amountKobo: 500000, refundReference: 'NF-REF-1', slaHours: 72 })
    expect(d.reasonLabel).toBe('I was debited but the transaction failed')
  })
  it('timeline is oldest first and is never invented', () => {
    expect(normalizeDispute(RAW).events.map((e) => e.status)).toEqual(['logged', 'verified'])
    expect(normalizeDispute({ reference: 'D', status: 'logged' }).events).toEqual([])
  })
  it('keeps only real messages and marks support', () => {
    const m = normalizeDispute(RAW).messages
    expect(m).toHaveLength(1)
    expect(m[0].fromSupport).toBe(true)
  })
  it('rejects non-objects and rows without a reference', () => {
    expect(normalizeDispute(null)).toBeNull()
    expect(normalizeDispute({ status: 'logged' })).toBeNull()
  })
  it('finds the open dispute among several', () => {
    const list = [normalizeDispute({ reference: 'A', status: 'rejected' }), normalizeDispute({ reference: 'B', status: 'inquiry' })]
    expect(firstOpenDispute(list).reference).toBe('B')
    expect(firstOpenDispute([list[0]])).toBeNull()
  })
})

describe('expectations', () => {
  it('uses the backend timeline or says nothing numeric', () => {
    expect(slaHoursOf({ meta: { sla_hours: 48 } })).toBe(48)
    expect(slaHoursOf({})).toBeNull()
    expect(slaHoursOf({ sla_hours: 'abc' })).toBeNull()
    expect(slaText(24)).toBe('within 24 hours')
    expect(slaText(72)).toBe('within 3 days')
    expect(slaText(null)).toBe('')
  })
})

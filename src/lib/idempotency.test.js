// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isDefinitiveError, newIdempotencyKey, stableStringify, unwrapResult } from './idempotency.js'

describe('idempotency helpers', () => {
  it('generates UUID v4 keys', () => {
    const k = newIdempotencyKey()
    expect(k).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(newIdempotencyKey()).not.toBe(k)
  })
  it('stableStringify ignores key order', () => {
    expect(stableStringify({ a: 1, b: { d: 1, c: 2 } })).toBe(stableStringify({ b: { c: 2, d: 1 }, a: 1 }))
    expect(stableStringify({ a: 1 })).not.toBe(stableStringify({ a: 2 }))
  })
  it('classifies definitive vs retryable errors', () => {
    expect(isDefinitiveError({ status: 400 })).toBe(true)
    expect(isDefinitiveError({ status: 422, code: 'insufficient_funds' })).toBe(true)
    expect(isDefinitiveError({ status: 409, code: 'request_in_progress' })).toBe(false)
    expect(isDefinitiveError({ status: 409, code: 'idempotency_conflict' })).toBe(true)
    for (const s of [0, 408, 429, 500, 503]) expect(isDefinitiveError({ status: s })).toBe(false)
  })
  it('unwrapResult reads withMeta results', () => {
    expect(unwrapResult({ data: { a: 1 }, replayed: true })).toEqual({ data: { a: 1 }, replayed: true })
    expect(unwrapResult({ a: 1 })).toEqual({ data: { a: 1 }, replayed: false })
  })
})

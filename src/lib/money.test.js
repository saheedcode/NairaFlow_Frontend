// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { formatCompact, formatNaira, koboToNaira, parseNairaToKobo } from './money.js'

describe('koboToNaira / formatNaira', () => {
  it('formats with grouping and exactly 2 decimals', () => {
    expect(koboToNaira(0)).toBe('0.00')
    expect(koboToNaira(5)).toBe('0.05')
    expect(koboToNaira(1050050)).toBe('10,500.50')
    expect(koboToNaira(100000000)).toBe('1,000,000.00')
    expect(formatNaira(1000000)).toBe('₦10,000.00')
    expect(formatNaira(-1050)).toBe('-₦10.50')
  })
  it('never renders a wrong amount for bad input', () => {
    for (const bad of [null, undefined, NaN, 10.5, 'abc', {}]) expect(koboToNaira(bad)).toBe('—')
  })
  it('handles values beyond float precision via strings/bigint', () => {
    expect(koboToNaira('900719925474099199')).toBe('9,007,199,254,740,991.99')
  })
  it('formatCompact is integer-only', () => {
    expect(formatCompact(99900)).toBe('₦999')
    expect(formatCompact(123400000)).toBe('₦1.2M')
    expect(formatCompact(250000000)).toBe('₦2.5M')
    expect(formatCompact(100000)).toBe('₦1K')
    expect(formatCompact(-150000)).toBe('-₦1.5K')
  })
})

describe('parseNairaToKobo', () => {
  it.each([
    ['1000', 100000],
    ['1,000.5', 100050],
    ['1,000.50', 100050],
    ['0.1', 10],
    ['0.01', 1],
    ['.5', 50],
    ['5.', 500],
    ['₦250', 25000],
    ['19.99', 1999],
    ['4.35', 435], // float: 4.35*100 = 434.99999999999994
    ['1.15', 115], // float: 1.15*100 = 114.99999999999999
    ['0.07', 7], // float: 0.07*100 = 7.000000000000001
  ])('parses %s', (input, expected) => {
    const r = parseNairaToKobo(input)
    expect(r).toEqual({ kobo: expected, error: null })
  })

  it('0.1 + 0.2 style values stay exact when parsed separately and summed as integers', () => {
    expect(parseNairaToKobo('0.1').kobo + parseNairaToKobo('0.2').kobo).toBe(30)
  })

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['abc', 'invalid'],
    ['1.2.3', 'invalid'],
    ['1,00.5', 'invalid'],
    ['.', 'invalid'],
    ['1e5', 'invalid'],
    ['-5', 'negative'],
    ['-0.5', 'negative'],
    ['1.234', 'too_many_decimals'],
    ['0', 'zero'],
    ['0.00', 'zero'],
  ])('rejects %j as %s', (input, error) => {
    expect(parseNairaToKobo(input)).toEqual({ kobo: null, error })
  })

  it('allows zero when asked, enforces min/max in kobo', () => {
    expect(parseNairaToKobo('0', { allowZero: true })).toEqual({ kobo: 0, error: null })
    expect(parseNairaToKobo('50', { min: 10000 }).error).toBe('too_small')
    expect(parseNairaToKobo('50', { max: 4999 }).error).toBe('too_large')
    expect(parseNairaToKobo('50', { max: 5000 }).kobo).toBe(5000)
  })

  it('rejects huge numbers instead of losing precision', () => {
    expect(parseNairaToKobo('99999999999999999999').error).toBe('too_large')
    expect(parseNairaToKobo('90,071,992,547,409.91')).toEqual({ kobo: Number.MAX_SAFE_INTEGER, error: null }) // exactly the limit
    expect(parseNairaToKobo('90,071,992,547,410').error).toBe('too_large') // one naira over
  })
  it('rejects non-strings', () => {
    expect(parseNairaToKobo(12.5).error).toBe('invalid')
    expect(parseNairaToKobo(undefined).error).toBe('empty')
  })
})

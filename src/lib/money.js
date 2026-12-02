// Money is integer kobo everywhere. All maths here uses BigInt/strings: never floating point.
export const NAIRA_SYMBOL = '₦'
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)

/** number|bigint|digit-string -> BigInt, or null when it is not an integer. */
function toBig(kobo) {
  if (typeof kobo === 'bigint') return kobo
  if (typeof kobo === 'number') return Number.isSafeInteger(kobo) ? BigInt(kobo) : null
  if (typeof kobo === 'string' && /^-?\d+$/.test(kobo.trim())) return BigInt(kobo.trim())
  return null
}

const group = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** 1050050 -> "10,500.50" (no symbol). Invalid input -> "—" so a bad value never renders as a wrong amount. */
export function koboToNaira(kobo) {
  const b = toBig(kobo)
  if (b === null) return '—'
  const neg = b < 0n
  const abs = neg ? -b : b
  const naira = abs / 100n
  const rest = abs % 100n
  return `${neg ? '-' : ''}${group(naira.toString())}.${rest.toString().padStart(2, '0')}`
}

/** 1050050 -> "₦10,500.50"; negatives as "-₦10.00". */
export function formatNaira(kobo) {
  const s = koboToNaira(kobo)
  if (s === '—') return s
  return s.startsWith('-') ? `-${NAIRA_SYMBOL}${s.slice(1)}` : `${NAIRA_SYMBOL}${s}`
}

/** Display-only compact form: ₦1.2K, ₦3.4M, ₦2B, ₦1.5T (integer arithmetic, truncated to 1 decimal). */
export function formatCompact(kobo) {
  const b = toBig(kobo)
  if (b === null) return '—'
  const neg = b < 0n
  const naira = (neg ? -b : b) / 100n
  const sign = neg ? '-' : ''
  const units = [[10n ** 12n, 'T'], [10n ** 9n, 'B'], [10n ** 6n, 'M'], [10n ** 3n, 'K']]
  for (const [size, suffix] of units) {
    if (naira >= size) {
      const tenths = (naira * 10n) / size
      const whole = tenths / 10n
      const frac = tenths % 10n
      return `${sign}${NAIRA_SYMBOL}${whole}${frac ? `.${frac}` : ''}${suffix}`
    }
  }
  return `${sign}${NAIRA_SYMBOL}${group(naira.toString())}`
}

/**
 * Parse user-typed naira ("1,000.5", "₦250", ".5") into integer kobo with no float maths.
 * @param {string} input
 * @param {{ min?: number, max?: number, allowZero?: boolean }} [opts] min/max in kobo
 * @returns {{ kobo: number|null, error: null|'empty'|'invalid'|'negative'|'too_many_decimals'|'zero'|'too_small'|'too_large' }}
 */
export function parseNairaToKobo(input, { min, max, allowZero = false } = {}) {
  const fail = (error) => ({ kobo: null, error })
  if (typeof input !== 'string') return fail(input === undefined || input === null ? 'empty' : 'invalid')
  let s = input.trim().replace(/^₦\s*/, '').replace(/\s+/g, '')
  if (s === '') return fail('empty')
  if (s.startsWith('-')) return /^-[\d.,]/.test(s) ? fail('negative') : fail('invalid')
  if (!/^(\d+|\d{1,3}(,\d{3})+)?(\.\d*)?$/.test(s) || !/\d/.test(s)) return fail('invalid')
  s = s.replace(/,/g, '')
  const [whole = '', frac = ''] = s.split('.')
  if (frac.length > 2) return fail('too_many_decimals')
  const big = BigInt(whole || '0') * 100n + BigInt(frac.padEnd(2, '0') || '0')
  if (big > MAX_SAFE) return fail('too_large')
  const kobo = Number(big)
  if (kobo === 0 && !allowZero) return fail('zero')
  if (min !== undefined && kobo < min) return fail('too_small')
  if (max !== undefined && kobo > max) return fail('too_large')
  return { kobo, error: null }
}

export const MONEY_ERROR_MESSAGES = {
  empty: 'Enter an amount.',
  invalid: 'Enter a valid amount, for example 5,000 or 5000.50.',
  negative: 'Amount cannot be negative.',
  too_many_decimals: 'Use at most 2 decimal places.',
  zero: 'Amount must be greater than zero.',
  too_small: 'Amount is below the minimum.',
  too_large: 'Amount is above the maximum.',
}

import { describe, expect, it } from 'vitest'
import { fundingStatus, nextCursorOf, normalizeFundingAccount, normalizeFundingItem } from './adapters.js'
import { accountPollDelay } from './useFundingData.js'

describe('normalizeFundingAccount', () => {
  it('active: reads number, bank and name; strips spaces from the number', () => {
    const a = normalizeFundingAccount({ status: 'active', account_number: '0123 456 789', bank_name: 'Wema Bank', account_name: 'NairaFlow - Ada Obi' })
    expect(a.state).toBe('active')
    expect(a.primary).toMatchObject({ number: '0123456789', bankName: 'Wema Bank', accountName: 'NairaFlow - Ada Obi' })
  })
  it('pending and unavailable come from the backend status', () => {
    expect(normalizeFundingAccount({ status: 'pending' }).state).toBe('pending')
    const u = normalizeFundingAccount({ status: 'unavailable', reason: 'Provider is down' })
    expect(u.state).toBe('unavailable')
    expect(u.reason).toBe('Provider is down')
  })
  it('"active" without a usable account number is unavailable, never an empty copy box', () => {
    expect(normalizeFundingAccount({ status: 'active' }).state).toBe('unavailable')
  })
  it('merchant list shape and the can_create flag', () => {
    const a = normalizeFundingAccount({ status: 'active', can_create: true, accounts: [{ id: 1, label: 'Shop', account_number: '111', bank_name: 'B' }, { id: 2, label: 'Web', account_number: '222' }] })
    expect(a.accounts.map((x) => x.label)).toEqual(['Shop', 'Web'])
    expect(a.canCreate).toBe(true)
    expect(normalizeFundingAccount([{ account_number: '1' }]).canCreate).toBe(false)
  })
  it('garbage in, null out', () => {
    expect(normalizeFundingAccount(null)).toBeNull()
    expect(normalizeFundingAccount('x')).toBeNull()
  })
})

describe('funding rows', () => {
  it('maps statuses; unknown values are pending, never successful', () => {
    expect(fundingStatus('successful')).toBe('successful')
    expect(fundingStatus('failed')).toBe('failed')
    expect(fundingStatus('weird')).toBe('pending')
    expect(fundingStatus(undefined)).toBe('pending')
  })
  it('keeps kobo as an integer and rejects bad amounts', () => {
    expect(normalizeFundingItem({ reference: 'R1', amount_kobo: 500000, status: 'successful' }).amountKobo).toBe(500000)
    expect(normalizeFundingItem({ reference: 'R1', amount_kobo: 12.5 }).amountKobo).toBeNull()
  })
  it('finds the next cursor in next_cursor, a next URL, or a bare token', () => {
    expect(nextCursorOf({ next_cursor: 'abc' })).toBe('abc')
    expect(nextCursorOf({ next: 'https://api.x/api/v1/wallet/funding/?cursor=zzz&limit=20' })).toBe('zzz')
    expect(nextCursorOf({ next: 'tok123' })).toBe('tok123')
    expect(nextCursorOf({ results: [] })).toBeUndefined()
    expect(nextCursorOf([])).toBeUndefined()
  })
})

describe('accountPollDelay', () => {
  it('backs off 3s, 5s, 8s, 13s and caps at 15s', () => {
    expect([0, 1, 2, 3, 4, 10].map(accountPollDelay)).toEqual([3000, 4800, 7680, 12288, 15000, 15000])
  })
})

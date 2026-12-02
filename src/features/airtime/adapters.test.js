import { describe, expect, it } from 'vitest'
import {
  airtimeBoundsIssue, buildPurchaseBody, detectNetwork, filterPlans, maskPhone, networkId, normalizeCatalog, normalizePurchase, presetsFor,
  recentNumbersFrom, recentPurchasesFrom, sizeMbFrom, toLocalPhone,
} from './adapters.js'

const CATALOG = {
  networks: [
    { code: 'MTN', name: 'MTN', airtime: { min_kobo: 5000, max_kobo: 5000000, presets_kobo: [10000, 100000, 9000000] }, data_plans: [{ code: 'm2', label: '2GB', validity: '30 days', price_kobo: 150000 }, { code: 'm1', label: '500MB', price_kobo: 50000 }, { code: 'bad', label: 'no price' }] },
    { code: 'airtel', name: 'Airtel' },
    { code: '9mobile' },
    { code: 'glo', enabled: false },
  ],
}

describe('catalog', () => {
  it('keeps enabled networks, sorts plans by price and drops plans without a known price', () => {
    const { networks } = normalizeCatalog(CATALOG)
    expect(networks.map((n) => n.id)).toEqual(['mtn', 'airtel', '9mobile'])
    expect(networks[0].plans.map((p) => p.code)).toEqual(['m1', 'm2'])
    expect(networks[0].plans[0].sizeMb).toBe(500)
    expect(networks[2].name).toBe('9mobile')
  })
  it('accepts plans listed at the top level and tags them by network', () => {
    const { networks } = normalizeCatalog({ networks: [{ code: 'glo' }], data_plans: [{ code: 'g1', label: '1GB', price_kobo: '100000', network: 'GLO' }, { code: 'z', label: '1GB', price_kobo: 1, network: 'mtn' }] })
    expect(networks[0].plans.map((p) => p.code)).toEqual(['g1'])
  })
  it('garbage in gives no networks, never a throw', () => {
    expect(normalizeCatalog(null).networks).toEqual([])
    expect(normalizeCatalog({ networks: [null, 5, 'x'] }).networks).toEqual([])
  })
  it('presets come from the catalog inside its min/max, else sensible defaults', () => {
    const { networks } = normalizeCatalog(CATALOG)
    expect(presetsFor(networks[0])).toEqual([10000, 100000])
    expect(presetsFor(networks[1]).length).toBeGreaterThan(0)
    expect(presetsFor(null)).toEqual([])
  })
  it('network ids are normalised', () => {
    expect(networkId('MTN Nigeria')).toBe('mtn')
    expect(networkId('9 Mobile')).toBe('9mobile')
    expect(networkId('Etisalat')).toBe('9mobile')
  })
})

describe('plans', () => {
  const plans = normalizeCatalog(CATALOG).networks[0].plans
  it('parses sizes', () => {
    expect(sizeMbFrom('1.5GB + 100 mins')).toBe(1536)
    expect(sizeMbFrom('500 MB')).toBe(500)
    expect(sizeMbFrom('Weekend')).toBeNull()
  })
  it('filters by search text and by size', () => {
    expect(filterPlans(plans, { query: '2gb' }).map((p) => p.code)).toEqual(['m2'])
    expect(filterPlans(plans, { size: 'small' }).map((p) => p.code)).toEqual(['m1'])
    expect(filterPlans(plans, { size: 'medium' }).map((p) => p.code)).toEqual(['m2'])
    expect(filterPlans(plans, {}).length).toBe(2)
  })
})

describe('phone', () => {
  it('local and masked forms', () => {
    expect(toLocalPhone('+2348031234567')).toBe('08031234567')
    expect(toLocalPhone('nonsense')).toBe('')
    expect(maskPhone('08031234567')).toBe('0803 *** 4567')
  })
  it('detects the network from the prefix (suggestion only)', () => {
    expect(detectNetwork('08031234567')).toBe('mtn')
    expect(detectNetwork('08021234567')).toBe('airtel')
    expect(detectNetwork('07051234567')).toBe('glo')
    expect(detectNetwork('08091234567')).toBe('9mobile')
    expect(detectNetwork('123')).toBeNull()
  })
})

describe('amount bounds and request body', () => {
  const mtn = normalizeCatalog(CATALOG).networks[0]
  it('checks the catalog min/max', () => {
    expect(airtimeBoundsIssue(4000, mtn).code).toBe('too_small')
    expect(airtimeBoundsIssue(6000000, mtn).code).toBe('too_large')
    expect(airtimeBoundsIssue(10000, mtn)).toBeNull()
    expect(airtimeBoundsIssue(null, mtn)).toBeNull()
  })
  it('data uses the catalog price and plan code; airtime uses the typed kobo; phone is E.164', () => {
    expect(buildPurchaseBody({ kind: 'data', network: mtn, phone: '08031234567', amountKobo: 1, plan: mtn.plans[1] })).toEqual({ type: 'data', network: 'MTN', phone: '+2348031234567', amount_kobo: 150000, plan_code: 'm2' })
    expect(buildPurchaseBody({ kind: 'airtime', network: mtn, phone: '8031234567', amountKobo: 50000 })).toEqual({ type: 'airtime', network: 'MTN', phone: '+2348031234567', amount_kobo: 50000 })
  })
})

describe('purchase result', () => {
  const fb = { kind: 'airtime', networkName: 'MTN', phone: '08031234567', amountKobo: 50000 }
  it('polled data wins and "refunded" is only claimed when the backend says so', () => {
    const p = normalizePurchase(fb, { reference: 'R1', status: 'processing' }, { reference: 'R1', status: 'reversed', reversal_reference: 'R1-REV' })
    expect(p).toMatchObject({ status: 'reversed', refunded: true, amountKobo: 50000, networkName: 'MTN' })
    expect(normalizePurchase(fb, { reference: 'R1', status: 'failed' }).refunded).toBe(false)
  })
  it('no source means no result', () => {
    expect(normalizePurchase(fb)).toBeNull()
    expect(normalizePurchase(fb, null, 'x')).toBeNull()
  })
})

describe('recents', () => {
  const data = {
    results: [
      { reference: 'A', type: 'airtime', status: 'successful', amount_kobo: 50000, metadata: { phone: '+2348031234567', network: 'MTN' }, created_at: '2026-11-28T10:00:00Z' },
      { reference: 'B', type: 'data_purchase', status: 'failed', amount_kobo: 100000, phone: '08021234567', network: 'airtel', plan_label: '1GB' },
      { reference: 'C', type: 'bank_transfer', amount_kobo: 1 },
      { reference: 'D', type: 'p2p_transfer' },
    ],
  }
  it('only airtime/data rows, newest first, with titles and local phones', () => {
    const r = recentPurchasesFrom(data)
    expect(r.map((x) => x.reference)).toEqual(['A', 'B'])
    expect(r[0]).toMatchObject({ phone: '08031234567', kind: 'airtime', title: 'Airtime - MTN' })
    expect(r[1]).toMatchObject({ kind: 'data', title: '1GB - Airtel' })
  })
  it('distinct numbers for one-tap reuse', () => {
    expect(recentNumbersFrom(recentPurchasesFrom(data)).map((n) => n.phone)).toEqual(['08031234567', '08021234567'])
    expect(recentPurchasesFrom(undefined)).toEqual([])
  })
})

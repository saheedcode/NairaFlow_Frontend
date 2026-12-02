// Turns the airtime/data endpoints' payloads into the small shapes the Buy Airtime & Data screen renders.
//
// Section A (the API contract) was not available when this was written, so field names are tolerant guesses.
// Every guess lives in this file (plus lib/api/endpoints.js for paths). If the backend differs, change it HERE and
// list the deviation in the report. Money is integer kobo. The client only DISPLAYS catalog prices; there is no
// airtime quote endpoint in the contract, so the confirmation shows the catalog price and the receipt shows what
// the backend actually charged (total_kobo from the purchase/transaction), never a client-computed figure.
import { koboOrNull, listFrom } from '../dashboard/adapters.js'
import { normalizeNgPhone } from '../../lib/phone.js'

const str = (v) => (v === null || v === undefined ? '' : String(v))

export const NETWORK_NAMES = { mtn: 'MTN', airtel: 'Airtel', glo: 'Glo', '9mobile': '9mobile' }
/** Used only when the catalog gives no preset amounts (naira -> kobo literals, display suggestions only). */
export const DEFAULT_PRESETS_KOBO = [10000, 20000, 50000, 100000, 200000, 500000]
/** Fallback bounds when the catalog has none; the backend still enforces its own. */
export const DEFAULT_MIN_KOBO = 5000 // ₦50

const slug = (v) => str(v).toLowerCase().replace(/[^a-z0-9]/g, '')
/** "9 Mobile", "9mobile", "etisalat" -> '9mobile'; "MTN Nigeria" -> 'mtn'. Unknown networks keep their own slug. */
export function networkId(v) {
  const s = slug(v)
  if (s.startsWith('mtn')) return 'mtn'
  if (s.startsWith('airtel')) return 'airtel'
  if (s.startsWith('glo')) return 'glo'
  if (s.startsWith('9mobile') || s.startsWith('etisalat')) return '9mobile'
  return s
}

// ---------- plan size (for the filter) ----------
/** "1.5GB", "500 MB", "2 GB + 100 mins" -> megabytes, or null. */
export function sizeMbFrom(label) {
  const m = str(label).match(/(\d+(?:\.\d+)?)\s*(tb|gb|mb)\b/i)
  if (!m) return null
  const n = Number(m[1])
  const unit = m[2].toLowerCase()
  return Math.round(unit === 'tb' ? n * 1024 * 1024 : unit === 'gb' ? n * 1024 : n)
}

export const SIZE_FILTERS = [
  { id: 'all', label: 'All sizes', test: () => true },
  { id: 'small', label: 'Up to 1GB', test: (mb) => mb !== null && mb <= 1024 },
  { id: 'medium', label: '1GB to 5GB', test: (mb) => mb !== null && mb > 1024 && mb <= 5 * 1024 },
  { id: 'large', label: 'Over 5GB', test: (mb) => mb !== null && mb > 5 * 1024 },
]

export function normalizePlan(raw, networkFallback = '') {
  if (!raw || typeof raw !== 'object') return null
  const code = str(raw.code ?? raw.plan_code ?? raw.id)
  const priceKobo = koboOrNull(raw.price_kobo ?? raw.amount_kobo)
  const label = str(raw.label ?? raw.name ?? raw.title).trim()
  if (!code || !label || priceKobo === null || priceKobo <= 0) return null // a plan without a known price is never offered
  return {
    code,
    label,
    validity: str(raw.validity ?? raw.validity_label ?? (raw.validity_days ? `${raw.validity_days} day${Number(raw.validity_days) === 1 ? '' : 's'}` : '')),
    priceKobo,
    sizeMb: koboOrNull(raw.size_mb) ?? sizeMbFrom(label),
    network: networkId(raw.network ?? raw.network_code ?? networkFallback),
  }
}

// ---------- catalog ----------
/**
 * -> { networks: [{ id, code, name, airtime: { minKobo, maxKobo, presetsKobo }, plans: [...] }] }
 * Accepts `{ networks: [...] }`, a bare array, or `{ results: [...] }`; plans nested per network or at the top
 * level (`data_plans` / `plans`, each tagged with its network).
 */
export function normalizeCatalog(data) {
  const rawNetworks = Array.isArray(data?.networks) ? data.networks : listFrom(data)
  const topPlans = [data?.data_plans, data?.plans, data?.data].find(Array.isArray) || []
  const seen = new Set()
  const networks = []
  for (const raw of rawNetworks) {
    if (!raw || typeof raw !== 'object') continue
    const code = str(raw.code ?? raw.network ?? raw.id ?? raw.slug)
    const id = networkId(code || raw.name)
    if (!id || seen.has(id) || raw.enabled === false || raw.available === false) continue
    seen.add(id)
    const a = raw.airtime && typeof raw.airtime === 'object' ? raw.airtime : raw
    const minKobo = koboOrNull(a.min_kobo ?? a.min_amount_kobo)
    const maxKobo = koboOrNull(a.max_kobo ?? a.max_amount_kobo)
    const presets = (Array.isArray(a.presets_kobo) ? a.presets_kobo : Array.isArray(a.presets) ? a.presets : []).map(koboOrNull).filter((k) => k !== null && k > 0)
    const nested = [raw.data_plans, raw.plans, raw.bundles].find(Array.isArray) || []
    const plans = [...nested.map((p) => normalizePlan(p, id)), ...topPlans.map((p) => normalizePlan(p)).filter((p) => p?.network === id)]
      .filter(Boolean)
      .filter((p, i, all) => all.findIndex((x) => x.code === p.code) === i)
      .sort((x, y) => x.priceKobo - y.priceKobo)
    networks.push({
      id,
      code: code || id,
      name: str(raw.name ?? raw.label).trim() || NETWORK_NAMES[id] || id.toUpperCase(),
      logoUrl: /^https:\/\//.test(str(raw.logo_url ?? raw.logo)) ? str(raw.logo_url ?? raw.logo) : '',
      airtime: { minKobo: minKobo ?? DEFAULT_MIN_KOBO, maxKobo, presetsKobo: presets },
      plans,
    })
  }
  return { networks }
}

/** Preset amounts for a network: the catalog's own when given, else the defaults; always inside [min, max]. */
export function presetsFor(network) {
  if (!network) return []
  const { minKobo, maxKobo, presetsKobo } = network.airtime
  const base = presetsKobo.length ? presetsKobo : DEFAULT_PRESETS_KOBO
  return base.filter((k) => k >= minKobo && (maxKobo === null || k <= maxKobo))
}

export function filterPlans(plans, { query = '', size = 'all' } = {}) {
  const q = str(query).trim().toLowerCase()
  const test = (SIZE_FILTERS.find((s) => s.id === size) || SIZE_FILTERS[0]).test
  return plans.filter((p) => (!q || `${p.label} ${p.validity}`.toLowerCase().includes(q)) && test(p.sizeMb))
}

// ---------- phone ----------
/** Local display form of a Nigerian number: "+2348031234567" -> "08031234567". */
export const toLocalPhone = (input) => {
  const e164 = normalizeNgPhone(input)
  return e164 ? `0${e164.slice(4)}` : ''
}
export const phoneDigits = (s) => str(s).replace(/[^\d+]/g, '').slice(0, 14)
/** Masks for receipts and recents: "08031234567" -> "0803 *** 4567". */
export const maskPhone = (input) => {
  const local = toLocalPhone(input)
  return local ? `${local.slice(0, 4)} *** ${local.slice(-4)}` : ''
}

// Longest prefix wins. Suggestion only: numbers can be ported between networks, so the user always decides.
const PREFIXES = {
  mtn: ['0703', '0704', '0706', '07025', '07026', '0803', '0806', '0810', '0813', '0814', '0816', '0903', '0906', '0913', '0916'],
  airtel: ['0701', '0708', '0802', '0808', '0812', '0901', '0902', '0904', '0907', '0912'],
  glo: ['0705', '0805', '0807', '0811', '0815', '0905', '0915'],
  '9mobile': ['0809', '0817', '0818', '0908', '0909'],
}
export function detectNetwork(input) {
  const local = toLocalPhone(input)
  if (!local) return null
  let best = null
  for (const [id, list] of Object.entries(PREFIXES)) {
    for (const p of list) if (local.startsWith(p) && (!best || p.length > best.len)) best = { id, len: p.length }
  }
  return best?.id ?? null
}

// ---------- amount checks ----------
/** Catalog bounds for airtime. Advice only: the backend still validates. */
export function airtimeBoundsIssue(kobo, network) {
  if (kobo === null || !network) return null
  const { minKobo, maxKobo } = network.airtime
  if (kobo < minKobo) return { code: 'too_small', min: minKobo }
  if (maxKobo !== null && kobo > maxKobo) return { code: 'too_large', max: maxKobo }
  return null
}

// ---------- purchase ----------
/**
 * Request body. `phone` is sent as E.164 (+234...), the same normalisation the signup form uses (deviation risk: if the
 * backend wants the local 0803... form, change it here). A data purchase sends `plan_code`; the amount is the catalog
 * price so the backend can reject a stale plan.
 */
export function buildPurchaseBody({ kind, network, phone, amountKobo, plan }) {
  const e164 = normalizeNgPhone(phone)
  return {
    type: kind, // 'airtime' | 'data'
    network: network.code,
    phone: e164,
    amount_kobo: kind === 'data' ? plan.priceKobo : amountKobo,
    ...(kind === 'data' ? { plan_code: plan.code } : {}),
  }
}

/** Merge the purchase response with the polled transaction (polled wins). Status is ONLY ever the backend's. */
export function normalizePurchase(fallback, ...sources) {
  const raws = sources.filter((s) => s && typeof s === 'object')
  if (!raws.length) return null
  const meta = (r) => (r.metadata && typeof r.metadata === 'object' ? r.metadata : {})
  const cp = (r) => (r.counterparty && typeof r.counterparty === 'object' ? r.counterparty : {})
  const pick = (...names) => {
    for (const r of [...raws].reverse()) for (const n of names) for (const o of [r, meta(r), cp(r)]) if (o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n]
    return undefined
  }
  const status = str(pick('status'))
  return {
    reference: str(pick('reference', 'transaction_reference')),
    status,
    kind: str(pick('type', 'kind')).toLowerCase().includes('data') ? 'data' : fallback?.kind || 'airtime',
    networkName: str(pick('network_name')) || fallback?.networkName || '',
    phone: str(pick('phone', 'phone_number', 'recipient_phone')) || fallback?.phone || '',
    planLabel: str(pick('plan_label', 'plan_name', 'bundle')) || fallback?.planLabel || '',
    amountKobo: koboOrNull(pick('amount_kobo')) ?? fallback?.amountKobo ?? null,
    feeKobo: koboOrNull(pick('fee_kobo')),
    totalKobo: koboOrNull(pick('total_kobo', 'total_debit_kobo')),
    createdAt: pick('created_at', 'timestamp') ?? null,
    failureReason: str(pick('failure_reason', 'failure_message', 'reason', 'message')),
    // "Refunded" is only claimed when the backend says so.
    refunded: status === 'reversed' || pick('refunded') === true || Boolean(pick('reversal_reference')),
  }
}

// ---------- recents (derived from real purchase history) ----------
const isVend = (raw) => /airtime|data/.test(str(raw.type).toLowerCase()) && !/bank|transfer/.test(str(raw.type).toLowerCase())

/** Recent airtime/data purchases, newest first. Rows without a usable phone still list; they just cannot be re-used. */
export function recentPurchasesFrom(data, max = 5) {
  const out = []
  for (const raw of listFrom(data)) {
    if (!raw || typeof raw !== 'object' || !isVend(raw)) continue
    const m = raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : {}
    const c = raw.counterparty && typeof raw.counterparty === 'object' ? raw.counterparty : {}
    const phone = toLocalPhone(str(raw.phone ?? raw.phone_number ?? raw.recipient_phone ?? m.phone ?? c.phone))
    const kind = /data/.test(str(raw.type).toLowerCase()) ? 'data' : 'airtime'
    const net = networkId(raw.network ?? raw.network_name ?? m.network ?? c.network ?? '')
    const plan = str(raw.plan_label ?? m.plan_label ?? raw.description)
    out.push({
      key: str(raw.reference || raw.id || `${raw.created_at}-${out.length}`),
      reference: str(raw.reference),
      kind,
      network: net,
      networkName: NETWORK_NAMES[net] || str(raw.network_name ?? ''),
      phone,
      title: `${kind === 'data' ? plan || 'Data' : 'Airtime'}${NETWORK_NAMES[net] ? ` - ${NETWORK_NAMES[net]}` : ''}`,
      amountKobo: koboOrNull(raw.amount_kobo),
      status: str(raw.status),
      createdAt: raw.created_at ?? raw.timestamp ?? null,
    })
    if (out.length >= max) break
  }
  return out
}

/** Distinct phone numbers from recents, for one-tap reuse. */
export function recentNumbersFrom(recents, max = 3) {
  const seen = new Set()
  const out = []
  for (const r of recents) {
    if (!r.phone || seen.has(r.phone)) continue
    seen.add(r.phone)
    out.push({ phone: r.phone, network: r.network })
    if (out.length >= max) break
  }
  return out
}

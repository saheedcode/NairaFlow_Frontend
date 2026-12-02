// Turns the bills endpoints' payloads into the small shapes the Pay Bills screen renders.
//
// Section A (the API contract) was not available when this was written, so field names are tolerant guesses.
// Every guess lives in this file (plus lib/api/endpoints.js for paths). If the backend differs, change it HERE and
// list the deviation in the report. Money is integer kobo. The client only DISPLAYS what the backend returns: the
// fee, VAT and total come from the quote/receipt, never from client arithmetic.
import { Droplet, FileText, Gamepad2, GraduationCap, Landmark, Tv, Wifi, Zap } from 'lucide-react'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { koboOrNull, listFrom } from '../dashboard/adapters.js'

const str = (v) => (v === null || v === undefined ? '' : String(v))
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null)
const slug = (v) => str(v).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

// ---------- categories ----------
/**
 * Category kinds this build has a UI for. Every one of them runs through the same shared flow (provider -> customer
 * validation -> amount or plan -> quote -> confirm -> pay). A category the backend enables whose kind is NOT listed
 * here (kind `other`) is hidden, never shown half-working.
 */
export const SUPPORTED_KINDS = ['electricity', 'cable', 'betting', 'education', 'government', 'water', 'internet']

/** Wording per kind: what the customer number is called, and the buttons around it. */
const KIND_META = {
  electricity: { idLabel: 'Meter number', noun: 'meter number', verify: 'Verify meter number', change: 'Change meter', placeholder: 'Enter meter number', title: 'Electricity' },
  cable: { idLabel: 'Smartcard / IUC number', noun: 'smartcard number', verify: 'Verify smartcard', change: 'Change smartcard', placeholder: 'Enter smartcard or IUC number', title: 'Cable TV' },
  betting: { idLabel: 'Betting account ID', noun: 'account ID', verify: 'Verify account', change: 'Change account', placeholder: 'Enter your account ID', title: 'Betting' },
  education: { idLabel: 'Reference number', noun: 'reference number', verify: 'Verify reference', change: 'Change reference', placeholder: 'Enter the reference number', title: 'Education' },
  government: { idLabel: 'Payment reference (RRR)', noun: 'payment reference', verify: 'Verify reference', change: 'Change reference', placeholder: 'Enter the payment reference', title: 'Government' },
  water: { idLabel: 'Account number', noun: 'account number', verify: 'Verify account', change: 'Change account', placeholder: 'Enter account number', title: 'Water' },
  internet: { idLabel: 'Account number', noun: 'account number', verify: 'Verify account', change: 'Change account', placeholder: 'Enter account number', title: 'Internet' },
}
const FALLBACK_META = { idLabel: 'Account number', noun: 'account number', verify: 'Verify account', change: 'Change account', placeholder: 'Enter account number', title: 'Bill' }
export const kindMeta = (kind) => KIND_META[kind] || FALLBACK_META

const KIND_ICONS = { electricity: Zap, cable: Tv, betting: Gamepad2, education: GraduationCap, government: Landmark, water: Droplet, internet: Wifi, other: FileText }

/** "electricity", "Cable TV", "cable_tv", "betting", "education_pin", "remita" -> a kind. Airtime/data have their own page. */
export function kindOf(value) {
  const s = slug(value)
  if (/electric|power|disco|energy/.test(s)) return 'electricity'
  if (/cable|tv|dstv|gotv|startimes/.test(s)) return 'cable'
  if (/^(airtime|data)$|airtime|mobile_data/.test(s)) return 'airtime'
  if (/bet|gaming|lottery/.test(s)) return 'betting'
  if (/educ|exam|waec|neco|jamb|pin/.test(s)) return 'education'
  if (/gov|remita|tax|levy/.test(s)) return 'government'
  if (/water/.test(s)) return 'water'
  if (/internet|broadband/.test(s)) return 'internet'
  return 'other'
}
export const iconForKind = (kind) => KIND_ICONS[kind] || FileText

/**
 * -> [{ id, slug, label, hint, kind, supported }]. Categories the backend does not enable are dropped (so betting,
 * Remita and education PINs only appear when supported), and so are categories this build has no UI for.
 * Airtime/data live on their own page and are not tabs here.
 */
export function normalizeCategories(data) {
  const seen = new Set()
  const out = []
  for (const raw of listFrom(data?.categories ?? data)) {
    const o = obj(raw)
    if (!o || o.enabled === false || o.available === false || o.is_active === false) continue
    const key = str(o.slug ?? o.code ?? o.id)
    const label = str(o.label ?? o.name ?? o.title).trim()
    if (!key || !label || seen.has(slug(key))) continue
    const kind = kindOf(`${key} ${label}`)
    if (kind === 'airtime' || !SUPPORTED_KINDS.includes(kind)) continue
    seen.add(slug(key))
    out.push({ id: slug(key), slug: key, label, hint: str(o.description ?? o.hint), kind, supported: true })
  }
  return out
}

// ---------- providers ----------
export const DEFAULT_VARIANTS = ['prepaid', 'postpaid']
export const VARIANT_LABELS = { prepaid: 'Prepaid', postpaid: 'Postpaid' }
const variantId = (v) => {
  const s = slug(v)
  return s.startsWith('pre') ? 'prepaid' : s.startsWith('post') ? 'postpaid' : ''
}

// ---------- bouquets (cable TV plans) ----------
/**
 * -> [{ code, name, priceKobo, validity, description }]. A bouquet without a code, a name or a positive price is
 * dropped: the price the user pays is ALWAYS one the backend listed, never a guess.
 */
export function normalizeBouquets(list) {
  const seen = new Set()
  const out = []
  for (const raw of Array.isArray(list) ? list : []) {
    const o = obj(raw)
    if (!o || o.enabled === false || o.is_active === false || o.available === false) continue
    const code = str(o.code ?? o.bouquet_code ?? o.plan_code ?? o.id)
    const name = str(o.name ?? o.label ?? o.title).trim()
    const priceKobo = koboOrNull(o.price_kobo ?? o.amount_kobo ?? o.price)
    if (!code || !name || priceKobo === null || priceKobo <= 0 || seen.has(code)) continue
    seen.add(code)
    out.push({ code, name, priceKobo, validity: str(o.validity ?? o.period ?? o.duration).trim(), description: str(o.description).trim() })
  }
  return out
}
const bouquetsOf = (o) => normalizeBouquets(o.bouquets ?? o.plans ?? o.packages)

const DOWN = /^(down|unavailable|offline|outage|disabled|maintenance)$/
/**
 * -> [{ id, code, name, logoUrl, minKobo, maxKobo, variants, bouquets, down }]. A provider the backend lists as disabled is
 * dropped; one it lists as down stays visible but cannot be chosen (so the user sees WHY, instead of it vanishing).
 */
export function normalizeProviders(data, kind = 'electricity') {
  const seen = new Set()
  const out = []
  for (const raw of listFrom(data?.providers ?? data)) {
    const o = obj(raw)
    if (!o || o.enabled === false || o.is_active === false) continue
    const code = str(o.code ?? o.id ?? o.slug)
    const name = str(o.name ?? o.label).trim()
    if (!code || !name || seen.has(code)) continue
    seen.add(code)
    const variants = (Array.isArray(o.meter_types ?? o.variants ?? o.types) ? o.meter_types ?? o.variants ?? o.types : []).map(variantId).filter(Boolean)
    out.push({
      id: code,
      code,
      name,
      logoUrl: /^https:\/\//.test(str(o.logo_url ?? o.logo)) ? str(o.logo_url ?? o.logo) : '',
      minKobo: koboOrNull(o.min_amount_kobo ?? o.min_kobo),
      maxKobo: koboOrNull(o.max_amount_kobo ?? o.max_kobo),
      // Prepaid/postpaid only exists for electricity; every other category has no meter type.
      variants: kind !== 'electricity' ? [] : variants.length ? [...new Set(variants)] : DEFAULT_VARIANTS,
      bouquets: bouquetsOf(o),
      down: o.available === false || DOWN.test(str(o.status).toLowerCase()) || o.is_up === false,
    })
  }
  return out
}

// ---------- validate ----------
/** Strip everything but letters and digits: meter numbers are never longer than a few dozen characters. */
export const cleanMeter = (v) => str(v).replace(/[^0-9A-Za-z]/g, '').slice(0, 20)
export const MIN_METER_LENGTH = 6

/** A validation failure we can show next to the field (bad meter) as opposed to one the user can only retry (outage, network). */
export const isProviderDown = (error) => error?.code === 'provider_unavailable' || error?.status === 502 || error?.status === 503 || error?.status === 504
export const isRetryableLookup = (error) => Boolean(error) && (error.isUnknownOutcome === true || !error.status || error.status >= 500 || error.status === 429 || error.status === 408)

/** Message for a failed customer lookup. A rejected meter uses the backend's own wording; outages and network errors never blame the number. */
export function validationMessage(error) {
  if (!error) return ''
  if (error.isUnknownOutcome || !error.status) return "We couldn't check this number right now. Check your connection and try again."
  if (error.status >= 500) return getErrorMessage(error)
  const field = error.fields?.customer_id ?? error.fields?.meter_number ?? error.fields?.account_number
  if (field) return field
  if (error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 403 && error.status !== 429 && error.serverMessage) return error.serverMessage
  if (error.status === 404) return "We couldn't find that number with this provider. Check it and try again."
  return getErrorMessage(error)
}

export function buildValidateBody({ category, provider, variant, customerId }) {
  return { category: category.slug, provider: provider.code, customer_id: customerId, ...(variant ? { meter_type: variant } : {}) }
}

/**
 * Validated customer. A validation without a name is treated as NOT validated: we never let a user pay a meter we
 * could not identify. `token` is an optional opaque id the backend wants echoed back on quote/pay.
 */
export function normalizeValidation(raw) {
  const o = obj(raw)
  if (!o) return null
  const c = obj(o.customer) || {}
  const name = str(o.customer_name ?? o.name ?? c.name).trim()
  if (!name) return null
  return {
    name,
    address: str(o.address ?? o.customer_address ?? c.address).trim(),
    customerId: str(o.customer_id ?? o.meter_number ?? c.customer_id),
    variant: variantId(o.meter_type ?? o.account_type ?? o.variant),
    minKobo: koboOrNull(o.min_amount_kobo ?? o.min_kobo),
    maxKobo: koboOrNull(o.max_amount_kobo ?? o.max_kobo),
    outstandingKobo: koboOrNull(o.outstanding_kobo ?? o.arrears_kobo),
    token: str(o.validation_id ?? o.validation_token ?? o.token),
    currentPlan: currentPlanOf(o, c),
    dueDate: str(o.due_date ?? o.next_renewal_date ?? o.expires_at ?? c.due_date).trim(),
    bouquets: bouquetsOf(o),
  }
}

/** The customer's current plan, as `{ code, name }` (either may be empty), from a string or an object. */
function currentPlanOf(o, c) {
  const raw = o.current_plan ?? o.current_bouquet ?? o.current_package ?? o.plan ?? c.current_plan
  if (raw && typeof raw === 'object') {
    const code = str(raw.code ?? raw.bouquet_code ?? raw.id)
    const name = str(raw.name ?? raw.label).trim()
    return code || name ? { code, name } : null
  }
  const name = str(raw).trim()
  return name ? { code: str(o.current_plan_code ?? o.current_bouquet_code), name } : null
}

/** Which listed bouquet is the customer's current one (by code, else by name)? null when we can't tell: renew is then not offered. */
export function currentBouquetOf(bouquets, currentPlan) {
  if (!currentPlan) return null
  const byCode = currentPlan.code ? bouquets.find((b) => b.code === currentPlan.code) : null
  if (byCode) return byCode
  const name = currentPlan.name.toLowerCase()
  return name ? bouquets.find((b) => b.name.toLowerCase() === name) || null : null
}

export const SUBSCRIPTION_LABELS = { renew: 'Renew current plan', change: 'Upgrade / change plan' }

/** Advice before we ask for a quote; the backend still enforces its own limits. Provider minimum wins over defaults. */
export function billAmountIssue(kobo, { minKobo, maxKobo } = {}) {
  if (kobo === null || kobo === undefined) return null
  if (minKobo != null && kobo < minKobo) return { code: 'too_small', min: minKobo }
  if (maxKobo != null && kobo > maxKobo) return { code: 'too_large', max: maxKobo }
  return null
}
/** The effective min/max: what validation said for this customer, else the provider's own. */
export const boundsFor = (provider, validation) => ({
  minKobo: validation?.minKobo ?? provider?.minKobo ?? null,
  maxKobo: validation?.maxKobo ?? provider?.maxKobo ?? null,
})

// ---------- quote ----------
const lineList = (v) =>
  (Array.isArray(v) ? v : [])
    .map((l, i) => {
      const o = obj(l)
      const kobo = o ? koboOrNull(o.amount_kobo ?? o.kobo) : null
      const label = o ? str(o.label ?? o.name).trim() : ''
      return label && kobo !== null && kobo > 0 ? { key: `${slug(label)}-${i}`, label, kobo } : null
    })
    .filter(Boolean)

/**
 * Fee/VAT quote -> { quoteId, amountKobo, totalKobo, lines: [{ key, label, kobo }], expiresAtMs }.
 * Needs a known amount and total: a half-known quote is rejected (null) so a fee is never invented.
 * Lines come from `fee_lines`/`tax_lines` when present, else from `fee_kobo`/`vat_kobo`.
 */
export function normalizeBillQuote(raw) {
  const o = obj(raw)
  if (!o) return null
  const amountKobo = koboOrNull(o.amount_kobo)
  const totalKobo = koboOrNull(o.total_kobo ?? o.total_debit_kobo)
  if (amountKobo === null || totalKobo === null) return null
  const fee = koboOrNull(o.fee_kobo)
  const vat = koboOrNull(o.vat_kobo ?? o.tax_kobo)
  const lines = [...lineList(o.fee_lines ?? o.fees), ...lineList(o.tax_lines ?? o.taxes)]
  if (!lines.length) {
    if (fee !== null && fee > 0) lines.push({ key: 'fee', label: 'Service fee', kobo: fee })
    if (vat !== null && vat > 0) lines.push({ key: 'vat', label: 'VAT', kobo: vat })
  }
  const expires = o.expires_at ? Date.parse(o.expires_at) : NaN
  return { quoteId: str(o.quote_id ?? o.id), amountKobo, totalKobo, lines, expiresAtMs: Number.isNaN(expires) ? null : expires }
}

/** The quote endpoint is optional: these errors mean "this backend has no quote", not "the quote failed". */
export const isQuoteUnsupported = (error) => error?.status === 404 || error?.status === 501 || error?.code === 'not_implemented'

export function buildQuoteBody({ category, provider, variant, customerId, amountKobo, validation, bouquet, subscriptionType }) {
  return {
    category: category.slug,
    provider: provider.code,
    customer_id: customerId,
    ...(variant ? { meter_type: variant } : {}),
    amount_kobo: amountKobo,
    ...(bouquet ? { bouquet_code: bouquet.code, subscription_type: subscriptionType } : {}),
    ...(validation?.token ? { validation_id: validation.token } : {}),
  }
}

/** Request body for bills/pay/. Sends the validation id and quote id back so the backend can reject a stale one. */
export function buildPayBody({ category, provider, variant, customerId, amountKobo, validation, quote, bouquet, subscriptionType }) {
  return {
    ...buildQuoteBody({ category, provider, variant, customerId, amountKobo, validation, bouquet, subscriptionType }),
    ...(quote?.quoteId ? { quote_id: quote.quoteId } : {}),
  }
}

// ---------- payment result ----------
/** Merge the pay response with the polled transaction (polled wins). Status is ONLY ever the backend's. */
export function normalizeBillPayment(fallback, ...sources) {
  const raws = sources.filter((s) => s && typeof s === 'object')
  if (!raws.length) return null
  const meta = (r) => obj(r.metadata) || {}
  const cp = (r) => obj(r.counterparty) || {}
  const pick = (...names) => {
    for (const r of [...raws].reverse()) for (const n of names) for (const o of [r, meta(r), cp(r)]) if (o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n]
    return undefined
  }
  const status = str(pick('status'))
  const fees = []
  for (const r of raws) {
    const l = lineList(r.fee_lines ?? r.fees)
    if (l.length) fees.splice(0, fees.length, ...l)
  }
  const taxes = []
  for (const r of raws) {
    const l = lineList(r.tax_lines ?? r.taxes)
    if (l.length) taxes.splice(0, taxes.length, ...l)
  }
  const fee = koboOrNull(pick('fee_kobo'))
  const vat = koboOrNull(pick('vat_kobo', 'tax_kobo'))
  if (!fees.length && fee !== null && fee > 0) fees.push({ key: 'fee', label: 'Service fee', kobo: fee })
  if (!taxes.length && vat !== null && vat > 0) taxes.push({ key: 'vat', label: 'VAT', kobo: vat })
  return {
    reference: str(pick('reference', 'transaction_reference')),
    status,
    categoryLabel: str(pick('category_name')) || fallback?.categoryLabel || 'Bill payment',
    idLabel: fallback?.idLabel || 'Account number',
    planName: str(pick('bouquet_name', 'plan_name', 'package_name')) || fallback?.planName || '',
    subscriptionType: str(pick('subscription_type')) || fallback?.subscriptionType || '',
    providerName: str(pick('provider_name')) || fallback?.providerName || '',
    variant: variantId(pick('meter_type', 'account_type', 'variant')) || fallback?.variant || '',
    customerId: str(pick('customer_id', 'meter_number', 'account_number')) || fallback?.customerId || '',
    customerName: str(pick('customer_name')) || fallback?.customerName || '',
    address: str(pick('address', 'customer_address')) || fallback?.address || '',
    token: str(pick('provider_token', 'token', 'electricity_token')),
    units: str(pick('units', 'kwh', 'units_purchased')),
    amountKobo: koboOrNull(pick('amount_kobo')) ?? fallback?.amountKobo ?? null,
    feeLines: fees,
    taxLines: taxes,
    totalKobo: koboOrNull(pick('total_kobo', 'total_debit_kobo')),
    createdAt: pick('created_at', 'timestamp') ?? null,
    failureReason: str(pick('failure_reason', 'failure_message', 'reason', 'message')),
    // "Refunded" is only claimed when the backend says so.
    refunded: status === 'reversed' || pick('refunded') === true || Boolean(pick('reversal_reference')),
  }
}

/** A prepaid electricity payment that succeeded but has no token yet: the token arrives a little later, keep checking. */
export const awaitingToken = (tx) => Boolean(tx && tx.status === 'successful' && tx.variant === 'prepaid' && !tx.token)

/** "1234567890" -> "1234 *** 7890": receipts and recents never show the full meter number outside the receipt itself. */
export const maskMeter = (v) => {
  const s = cleanMeter(v)
  return s.length <= 6 ? s : `${s.slice(0, 4)} *** ${s.slice(-4)}`
}

// ---------- recents (derived from real payment history) ----------
const BILL_TYPE = /electric|cable|tv|dstv|gotv|startimes|bill|betting|education|pin|remita|government|tax|levy|utility|water|internet|power/
const NOT_BILL = /airtime|data|transfer|funding|withdraw/

/** Recent bill payments, newest first, from the transactions list (no separate endpoint, no sample data). */
export function recentBillsFrom(data, max = 5) {
  const out = []
  for (const raw of listFrom(data)) {
    const o = obj(raw)
    if (!o) continue
    const type = str(o.type).toLowerCase()
    if (!BILL_TYPE.test(type) || NOT_BILL.test(type)) continue
    const m = obj(o.metadata) || {}
    const kind = kindOf(type)
    const provider = str(o.provider_name ?? m.provider_name ?? o.provider ?? m.provider)
    out.push({
      key: str(o.reference || o.id || `${o.created_at}-${out.length}`),
      reference: str(o.reference),
      kind,
      title: `${KIND_META[kind]?.title || str(o.type).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}${provider ? ` - ${provider}` : ''}`,
      amountKobo: koboOrNull(o.amount_kobo),
      status: str(o.status),
      createdAt: o.created_at ?? o.timestamp ?? null,
    })
    if (out.length >= max) break
  }
  return out
}

// ---------- saved beneficiaries (meter / smartcard / account) ----------
/** Backend has no bill beneficiaries (404/501/not_implemented): hide the panel instead of showing an error. */
export const billBeneficiariesUnsupported = (err) => Boolean(err) && (err.status === 404 || err.status === 501 || err.code === 'not_implemented')

/**
 * -> [{ id, label, customerId, name, providerCode, providerName, variant, categorySlug }]. An entry without an id or
 * a customer number is dropped. `categorySlug` filters client-side too, in case the backend ignores `?category=`.
 */
export function normalizeBillBeneficiaries(data, categorySlug = '') {
  const out = []
  for (const raw of listFrom(data)) {
    const o = obj(raw)
    if (!o) continue
    const customerId = cleanMeter(o.customer_id ?? o.meter_number ?? o.smartcard_number ?? o.account_number)
    const id = str(o.id)
    if (!id || customerId.length < MIN_METER_LENGTH) continue
    const cat = str(o.category ?? o.category_slug)
    if (categorySlug && cat && slug(cat) !== slug(categorySlug)) continue
    const name = str(o.customer_name ?? o.name).trim()
    out.push({
      id,
      customerId,
      name,
      label: str(o.label ?? o.nickname).trim() || name || maskMeter(customerId),
      providerCode: str(o.provider ?? o.provider_code),
      providerName: str(o.provider_name),
      variant: variantId(o.meter_type ?? o.variant),
      categorySlug: cat,
    })
  }
  return out
}

export function buildBeneficiaryBody({ category, provider, variant, customerId, validation }) {
  return {
    category: category.slug,
    provider: provider.code,
    customer_id: customerId,
    ...(variant ? { meter_type: variant } : {}),
    customer_name: validation.name,
  }
}

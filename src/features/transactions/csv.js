// Client-side CSV export of the transactions on the current page (wallet/transactions/ rows). Reviewed in Part 19.
// This is NOT the statement export: the full, authenticated CSV comes from wallet/statement/?export=csv (Part 20).
//
// CSV injection: a cell that starts with = + - @ (or a tab/CR) is run as a formula by Excel, Sheets and LibreOffice.
// Every cell that could be attacker-influenced (descriptions can carry text written by someone else)
// goes through csvCell(), which prefixes a single quote so the cell is plain text.
import { formatLagosDateTime, lagosDayKey } from '../../lib/dates.js'
import { statusLabel } from '../../lib/statuses.js'
import { typeLabel } from '../dashboard/adapters.js'

const FORMULA_START = /^[\t\r]|^\s*[=+\-@]/

/** One safely quoted CSV cell. */
export function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value)
  if (FORMULA_START.test(s)) s = `'${s}`
  return `"${s.replaceAll('"', '""')}"`
}

/** Integer kobo -> plain decimal naira ("1050050" -> "10500.50", no grouping, no symbol). Invalid -> "". Never floats. */
export function koboToDecimal(kobo) {
  if (kobo === null || kobo === undefined) return ''
  let b
  try {
    b = BigInt(kobo)
  } catch {
    return ''
  }
  const neg = b < 0n
  const abs = neg ? -b : b
  return `${neg ? '-' : ''}${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`
}

export const CSV_HEADERS = ['Reference', 'Date (Lagos)', 'Type', 'Description', 'Direction', 'Amount (NGN)', 'Balance after (NGN)', 'Status']

const directionText = (d) => (d === 'in' ? 'Credit' : d === 'out' ? 'Debit' : '')

/** Rows are normalised list rows (see adapters.normalizeRow). Amounts are unsigned; the Direction column carries the sign. */
export function buildCsv(rows) {
  const lines = [CSV_HEADERS, ...rows.map((r) => [
    r.reference,
    formatLagosDateTime(r.createdAt),
    typeLabel(r.type),
    r.description, // the backend text, not the screen's fallback label
    directionText(r.direction),
    koboToDecimal(r.amountKobo),
    koboToDecimal(r.balanceAfterKobo),
    statusLabel(r.status),
  ])]
  return lines.map((l) => l.map(csvCell).join(',')).join('\r\n')
}

export const csvFileName = (now = new Date()) => `nairaflow-transactions-${lagosDayKey(now)}.csv`

/** Trigger a browser download. The BOM makes Excel read the file as UTF-8 (names with accents, the naira sign). */
export function downloadCsv(text, filename = csvFileName()) {
  const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename, rel: 'noopener' })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

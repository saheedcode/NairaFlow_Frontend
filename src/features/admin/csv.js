// CSV export of the commission rows loaded on screen. Sender/recipient names are chosen by customers, so every cell goes
// through csvCell() (the transactions exporter's formula-injection guard: = + - @ become plain text).
import { lagosDayKey, formatLagosDateTime } from '../../lib/dates.js'
import { statusLabel } from '../../lib/statuses.js'
import { csvCell, downloadCsv, koboToDecimal } from '../transactions/csv.js'
import { formatBps } from './adapters.js'

export const COMMISSION_CSV_HEADERS = ['Reference', 'Date (Lagos)', 'Sender', 'Recipient', 'Transfer amount (NGN)', 'Rate', 'Commission (NGN)', 'Total debit (NGN)', 'Status', 'Settlement']

export function buildCommissionCsv(rows) {
  const lines = [
    COMMISSION_CSV_HEADERS,
    ...rows.map((r) => [
      r.reference,
      formatLagosDateTime(r.createdAt),
      r.sender,
      r.recipient,
      koboToDecimal(r.transferKobo),
      r.rateBps === null ? '' : formatBps(r.rateBps),
      koboToDecimal(r.commissionKobo),
      koboToDecimal(r.totalDebitKobo),
      r.status ? statusLabel(r.status) : '',
      r.settlement ? statusLabel(r.settlement) : '',
    ]),
  ]
  return lines.map((l) => l.map(csvCell).join(',')).join('\r\n')
}

export const commissionCsvFileName = (now = new Date()) => `nairaflow-commissions-${lagosDayKey(now)}.csv`

export const downloadCommissionCsv = (rows) => downloadCsv(buildCommissionCsv(rows), commissionCsvFileName())

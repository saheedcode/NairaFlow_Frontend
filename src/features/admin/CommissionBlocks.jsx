import { useState } from 'react'
import { ChevronRight, Download, ReceiptText, RefreshCw, Search, X } from 'lucide-react'
import { Card } from '../../components/dashboard/ui.jsx'
import { Button, CopyButton, EmptyState, Modal, SkeletonRows } from '../../components/ui/index.js'
import StatusPill from '../../components/ui/StatusPill.jsx'
import { formatLagosDateTime } from '../../lib/dates.js'
import { formatNaira } from '../../lib/money.js'
import { useSearchBox } from '../../hooks/useSearchBox.js'
import { COMMISSION_STATUS_OPTIONS, SEARCH_MAX, SETTLEMENT_OPTIONS, activePresetId, datePresets, formatBps, hasActiveCommissionFilters } from './adapters.js'
import { AdminErrorState } from './AdminShared.jsx'

const selectCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-ink outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15'
const labelCls = 'mb-1.5 block text-xs font-bold text-ink-700'

function TextFilter({ id, label, placeholder, value, onCommit }) {
  const box = useSearchBox(value, onCommit)
  return (
    <div>
      <label htmlFor={id} className={labelCls}>{label}</label>
      <div className="field !rounded-xl !px-3.5 !py-2.5">
        <Search className="h-4 w-4 shrink-0 text-ink-500" aria-hidden="true" />
        <input id={id} type="search" value={box.text} maxLength={SEARCH_MAX} onChange={(e) => box.setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), box.flush())} placeholder={placeholder} autoComplete="off" />
      </div>
    </div>
  )
}

/** Filters live in the URL (the page owns that); this only renders them and reports changes. */
export function CommissionFilters({ filters, onChange, onClear }) {
  const [rangeError, setRangeError] = useState('')
  const presets = datePresets()
  const activePreset = activePresetId(filters)

  function changeDate(key, value) {
    const next = { ...filters, [key]: value }
    if (next.from && next.to && next.from > next.to) {
      setRangeError('"From" must be on or before "To".')
      return
    }
    setRangeError('')
    onChange({ [key]: value })
  }

  return (
    <Card className="!p-4 sm:!p-5">
      <form role="search" aria-label="Filter commission history" onSubmit={(e) => e.preventDefault()} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <TextFilter id="cm-reference" label="Transaction reference" placeholder="e.g. NF-20261128-…" value={filters.reference} onCommit={(v) => onChange({ reference: v }, { replace: true })} />
          <TextFilter id="cm-sender" label="Sender" placeholder="Name, wallet or email" value={filters.sender} onCommit={(v) => onChange({ sender: v }, { replace: true })} />
          <TextFilter id="cm-recipient" label="Recipient" placeholder="Name, wallet or email" value={filters.recipient} onCommit={(v) => onChange({ recipient: v }, { replace: true })} />
          <div>
            <label htmlFor="cm-status" className={labelCls}>Status</label>
            <select id="cm-status" className={selectCls} value={filters.status} onChange={(e) => onChange({ status: e.target.value })}>
              {COMMISSION_STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cm-settlement" className={labelCls}>Settlement</label>
            <select id="cm-settlement" className={selectCls} value={filters.settlement} onChange={(e) => onChange({ settlement: e.target.value })}>
              {SETTLEMENT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cm-from" className={labelCls}>From</label>
            <input id="cm-from" type="date" className={selectCls} value={filters.from} max={filters.to || undefined} onChange={(e) => changeDate('from', e.target.value)} />
          </div>
          <div>
            <label htmlFor="cm-to" className={labelCls}>To</label>
            <input id="cm-to" type="date" className={selectCls} value={filters.to} min={filters.from || undefined} onChange={(e) => changeDate('to', e.target.value)} />
          </div>
        </div>
        {rangeError && <p role="alert" className="text-xs font-semibold text-red-600">{rangeError}</p>}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick date ranges">
          {presets.map((p) => {
            const on = activePreset === p.id
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => { setRangeError(''); onChange({ from: p.from, to: p.to }) }}
                className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${on ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-glow' : 'bg-white text-ink-700 shadow-sm ring-1 ring-slate-100 hover:bg-slate-50'}`}
              >
                {p.label}
              </button>
            )
          })}
          {hasActiveCommissionFilters(filters) && (
            <button type="button" onClick={() => { setRangeError(''); onClear() }} className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-bold text-royal hover:bg-blue-50">
              <X className="h-4 w-4" aria-hidden="true" /> Clear filters
            </button>
          )}
        </div>
      </form>
    </Card>
  )
}

// ---------- rows ----------
const GRID = 'xl:grid xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,.9fr)_60px_minmax(0,.9fr)_minmax(0,.9fr)_minmax(0,.8fr)_minmax(0,.9fr)_20px] xl:items-center xl:gap-3'
const dash = (v) => v || '—'

function SettlementPill({ value }) {
  return value ? <StatusPill status={value} /> : <span className="text-ink-500">—</span>
}

function CommissionRow({ row, onOpen }) {
  const parties = `${dash(row.sender)} → ${dash(row.recipient)}`
  return (
    <li>
      <button type="button" onClick={() => onOpen(row)} aria-label={`Commission ${row.reference || ''}, ${formatNaira(row.commissionKobo)}. View details`} className={`block w-full px-5 py-4 text-left transition hover:bg-slate-50/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-royal ${GRID}`}>
        {/* Card layout below xl */}
        <div className="xl:hidden">
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block break-all text-sm font-bold">{dash(row.reference)}</span>
              <span className="block text-xs text-ink-500">{formatLagosDateTime(row.createdAt)}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-xs text-ink-500">Commission</span>
              <span className="block font-extrabold text-brand-600">{formatNaira(row.commissionKobo)}</span>
            </span>
          </div>
          <p className="mt-2 break-words text-sm text-ink-700">{parties}</p>
          <p className="mt-1 text-xs text-ink-500">Transfer {formatNaira(row.transferKobo)} · Rate {row.rateBps === null ? '—' : formatBps(row.rateBps)} · Total debit {formatNaira(row.totalDebitKobo)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {row.status && <StatusPill status={row.status} />}
            <SettlementPill value={row.settlement} />
          </div>
        </div>
        {/* Table layout from xl */}
        <span className="hidden min-w-0 break-all text-sm font-bold xl:block">{dash(row.reference)}</span>
        <span className="hidden text-sm text-ink-700 xl:block">{formatLagosDateTime(row.createdAt)}</span>
        <span className="hidden min-w-0 break-words text-sm xl:block">{parties}</span>
        <span className="hidden text-sm xl:block">{formatNaira(row.transferKobo)}</span>
        <span className="hidden text-sm xl:block">{row.rateBps === null ? '—' : formatBps(row.rateBps)}</span>
        <span className="hidden text-sm font-extrabold text-brand-600 xl:block">{formatNaira(row.commissionKobo)}</span>
        <span className="hidden text-sm xl:block">{formatNaira(row.totalDebitKobo)}</span>
        <span className="hidden xl:block">{row.status ? <StatusPill status={row.status} /> : '—'}</span>
        <span className="hidden xl:block"><SettlementPill value={row.settlement} /></span>
        <ChevronRight className="hidden h-4 w-4 text-ink-400 xl:block" aria-hidden="true" />
      </button>
    </li>
  )
}

function ColumnHeads() {
  return (
    <div className={`hidden border-b border-slate-100 bg-slate-50/70 px-5 py-4 text-sm font-bold text-ink-700 ${GRID}`}>
      <span>Reference</span><span>Date &amp; Time</span><span>Sender → Recipient</span><span>Transfer</span><span>Rate</span><span>Commission</span><span>Total debit</span><span>Status</span><span>Settlement</span><span />
    </div>
  )
}

/** The results card: skeleton, 403 / error with Retry, empty (filtered or not), rows, and a Load more footer with its own error. */
export function CommissionResults({ list, filters, onOpen, onClear }) {
  const { rows, total, isPending, isError, error, refetch, isFetching, isRefetching, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } = list
  const filtered = hasActiveCommissionFilters(filters)
  let body
  if (isPending) body = <div className="p-5" aria-busy="true"><SkeletonRows rows={6} /></div>
  else if (isError && rows.length === 0) body = <AdminErrorState error={error} title="Couldn't load commission history" onRetry={refetch} retrying={isFetching} />
  else if (rows.length === 0) {
    body = filtered ? (
      <EmptyState icon={ReceiptText} title="No commissions match these filters" description="Try a different date range, status or search." action={<Button variant="outline" onClick={onClear}>Clear filters</Button>} />
    ) : (
      <EmptyState icon={ReceiptText} title="No commission yet" description="Commission is recorded here for every transfer that earns a fee." />
    )
  } else {
    body = (
      <>
        <ColumnHeads />
        <ul className="divide-y divide-slate-100">{rows.map((r) => <CommissionRow key={r.key} row={r} onOpen={onOpen} />)}</ul>
      </>
    )
  }
  const countText = rows.length === 0 ? '' : total !== null ? `Showing ${rows.length} of ${total} commissions` : `${rows.length} commission${rows.length === 1 ? '' : 's'} loaded`
  return (
    <Card className="!p-0 overflow-hidden" aria-label="Commission history">
      {isError && rows.length > 0 && !isFetchNextPageError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-900">
          <span>We couldn't refresh the list. Showing what we last loaded.</span>
          <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={refetch} loading={isRefetching}>Retry</Button>
        </div>
      )}
      {body}
      {rows.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between md:px-6">
          <p role="status" className="text-sm text-ink-700">{countText}</p>
          {isFetchNextPageError && <p role="alert" className="text-sm font-semibold text-red-600">Couldn't load more.</p>}
          {hasNextPage && <Button variant="outline" onClick={() => fetchNextPage()} loading={isFetchingNextPage}>{isFetchNextPageError ? 'Try again' : 'Load more'}</Button>}
        </div>
      )}
    </Card>
  )
}

export function CommissionActions({ list, onExport }) {
  const { rows, hasNextPage, refetch, isFetching, isPending } = list
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={() => refetch()} loading={isFetching && !isPending} aria-label="Refresh commission history" className="!rounded-xl !border-slate-200 !bg-white !py-3 shadow-sm">
        {!isFetching && <RefreshCw className="h-4 w-4" aria-hidden="true" />} Refresh
      </Button>
      <Button
        variant="outline"
        onClick={onExport}
        disabled={rows.length === 0}
        title={hasNextPage ? 'Exports the commissions loaded so far. Load more to include older ones.' : undefined}
        className="!rounded-xl !border-royal !bg-white !py-3 !font-bold !text-royal-900 shadow-sm hover:!bg-blue-50"
      >
        <Download className="h-4 w-4" aria-hidden="true" /> Export CSV{rows.length > 0 ? ` (${rows.length})` : ''}
      </Button>
    </div>
  )
}

// ---------- detail ----------
function Line({ label, children }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[9rem_1fr] sm:gap-4">
      <dt className="text-sm text-ink-500">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-semibold">{children}</dd>
    </div>
  )
}

/** Row detail. Names are rendered as plain text (React escapes them). The amounts are the backend's figures, not recomputed. */
export function CommissionDetail({ row, onClose }) {
  return (
    <Modal open={Boolean(row)} onClose={onClose} title="Commission details" description={row?.reference ? `Transaction ${row.reference}` : undefined} className="!max-w-lg">
      {row && (
        <>
          <dl className="divide-y divide-slate-100" data-testid="commission-detail">
            <Line label="Reference"><span className="break-all">{dash(row.reference)}</span> {row.reference && <CopyButton value={row.reference} label="Copy reference" />}</Line>
            <Line label="Date">{dash(formatLagosDateTime(row.createdAt))}</Line>
            <Line label="Sender">{dash(row.sender)}</Line>
            <Line label="Recipient">{dash(row.recipient)}</Line>
            <Line label="Transfer amount">{formatNaira(row.transferKobo)}</Line>
            <Line label="Commission rate">{row.rateBps === null ? '—' : formatBps(row.rateBps)}</Line>
            <Line label="Commission">{formatNaira(row.commissionKobo)}</Line>
            <Line label="Total debit">{formatNaira(row.totalDebitKobo)}</Line>
            <Line label="Status">{row.status ? <StatusPill status={row.status} /> : '—'}</Line>
            <Line label="Settlement"><SettlementPill value={row.settlement} /></Line>
            {row.settledAt && <Line label="Settled on">{formatLagosDateTime(row.settledAt)}</Line>}
          </dl>
          <div className="mt-5 flex justify-end"><Button variant="outline" onClick={onClose}>Close</Button></div>
        </>
      )}
    </Modal>
  )
}

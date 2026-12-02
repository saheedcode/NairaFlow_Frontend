import { ChevronLeft, ChevronRight, Download, ReceiptText, RefreshCw, X } from 'lucide-react'
import { Button, EmptyState, ErrorState, SkeletonRows } from '../../components/ui/index.js'
import { Card } from '../../components/dashboard/ui.jsx'
import StatusPill from '../../components/ui/StatusPill.jsx'
import { formatNaira } from '../../lib/money.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { iconFor, typeLabel } from '../dashboard/adapters.js'
import { DIRECTION_OPTIONS, PAGE_SIZES, STATUS_OPTIONS, activePresetId, amountView, datePresets, hasActiveFilters, rangeText } from './adapters.js'

/**
 * There is no per-transaction page any more (details open in a dialog on the list). The dispute screens, which are switched
 * off and deleted in Part 37, still import this; it points at the list.
 */
export const detailPath = () => '/dashboard/transactions'

// ---------- filters ----------
const selectCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-ink outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15'
const labelCls = 'mb-1.5 block text-xs font-bold text-ink-700'

/**
 * Direction, type, status and date range. Every change goes straight to the URL (the page owns that), and an invalid range
 * is reported here without sending anything. There is no text search: the backend does not offer one.
 * @param {{ filters: object, typeOptions: Array<{value: string, label: string}>, rangeError: string, onChange: (patch: object) => void, onClear: () => void }} props
 */
export function TransactionFilters({ filters, typeOptions, rangeError, onChange, onClear }) {
  const presets = datePresets()
  const activePreset = activePresetId({ from: filters.date_from, to: filters.date_to })
  const dateProps = rangeError ? { 'aria-invalid': true, 'aria-describedby': 'tx-range-error' } : {}

  return (
    <Card className="!p-4 sm:!p-5">
      <form role="search" aria-label="Filter transactions" onSubmit={(e) => e.preventDefault()} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="tx-direction" className={labelCls}>Direction</label>
            <select id="tx-direction" className={selectCls} value={filters.direction} onChange={(e) => onChange({ direction: e.target.value })}>
              {DIRECTION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tx-type" className={labelCls}>Type</label>
            <select id="tx-type" className={selectCls} value={filters.type} onChange={(e) => onChange({ type: e.target.value })}>
              {typeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tx-status" className={labelCls}>Status</label>
            <select id="tx-status" className={selectCls} value={filters.status} onChange={(e) => onChange({ status: e.target.value })}>
              {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tx-from" className={labelCls}>From</label>
            <input id="tx-from" type="date" className={selectCls} value={filters.date_from} onChange={(e) => onChange({ date_from: e.target.value })} {...dateProps} />
          </div>
          <div>
            <label htmlFor="tx-to" className={labelCls}>To</label>
            <input id="tx-to" type="date" className={selectCls} value={filters.date_to} onChange={(e) => onChange({ date_to: e.target.value })} {...dateProps} />
          </div>
        </div>
        {rangeError && <p id="tx-range-error" role="alert" className="text-xs font-semibold text-red-600">{rangeError}</p>}

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick date ranges">
          {presets.map((p) => {
            const on = activePreset === p.id
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ date_from: p.from, date_to: p.to })}
                className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${on ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-glow' : 'bg-white text-ink-700 shadow-sm ring-1 ring-slate-100 hover:bg-slate-50'}`}
              >
                {p.label}
              </button>
            )
          })}
          {hasActiveFilters(filters) && (
            <button type="button" onClick={onClear} className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-bold text-royal hover:bg-blue-50">
              <X className="h-4 w-4" aria-hidden="true" /> Clear filters
            </button>
          )}
        </div>
      </form>
    </Card>
  )
}

// ---------- rows ----------
const GRID = 'md:grid md:grid-cols-[minmax(140px,1fr)_minmax(0,1.8fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-3'
const TONE = { in: 'text-brand-600', out: 'text-red-600', neutral: 'text-ink-700' }
const ICON_TINT = { in: 'bg-blue-100 text-blue-600', out: 'bg-brand-100 text-brand-600', none: 'bg-slate-100 text-ink-700' }

function Amount({ tx }) {
  const v = amountView(tx)
  if (tx.amountKobo === null) return <span>—</span>
  return (
    <span className={`whitespace-nowrap font-extrabold ${TONE[v.tone]} ${tx.status === 'reversed' ? 'line-through' : ''}`}>
      <span className="sr-only">{v.sr}</span>
      {v.sign}{formatNaira(tx.amountKobo)}
    </span>
  )
}

/**
 * One row. The whole row is a single button that opens the details dialog (a real button: keyboard, focus ring and screen
 * readers all work, and the dialog returns focus here when it closes).
 * @param {{ tx: object, onOpen: (tx: object) => void }} props
 */
export function TransactionRow({ tx, onOpen }) {
  const Icon = iconFor(tx)
  const tint = ICON_TINT[tx.direction || 'none']
  const date = formatLagosDateTime(tx.createdAt)
  const label = typeLabel(tx.type)
  const balance = tx.balanceAfterKobo === null ? '—' : formatNaira(tx.balanceAfterKobo)
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(tx)}
        aria-haspopup="dialog"
        aria-label={`View details: ${tx.title}, ${date}`}
        className={`block w-full px-5 py-4 text-left transition hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-500/25 ${GRID}`}
      >
        {/* Mobile card */}
        <span className="flex items-center gap-3.5 md:hidden">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${tint}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{tx.title}</span>
            <span className="block text-xs text-ink-500">{date}</span>
            <span className="mt-1 block text-xs font-medium text-ink-500">{label}</span>
          </span>
          <span className="flex flex-col items-end gap-1.5 text-sm"><Amount tx={tx} /><StatusPill status={tx.status} /></span>
        </span>

        {/* Desktop row */}
        <span className="hidden whitespace-nowrap text-sm text-ink-700 md:block">{date}</span>
        <span className="hidden min-w-0 items-center gap-3.5 md:flex">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${tint}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
          <span className="min-w-0">
            <span className="block truncate font-bold">{tx.title}</span>
            {tx.reference && <span className="block truncate text-xs text-ink-500">{tx.reference}</span>}
          </span>
        </span>
        <span className="hidden truncate text-sm text-ink-700 md:block">{label}</span>
        <span className="hidden text-sm md:block"><Amount tx={tx} /></span>
        <span className="hidden whitespace-nowrap text-sm text-ink-700 md:block">{balance}</span>
        <span className="hidden md:block"><StatusPill status={tx.status} /></span>
      </button>
    </li>
  )
}

function ColumnHeads() {
  return (
    <div className={`hidden border-b border-slate-100 bg-slate-50/70 px-5 py-4 text-sm font-bold text-ink-700 ${GRID}`}>
      <span>Date &amp; Time</span><span>Description</span><span>Type</span><span>Amount</span><span>Balance after</span><span>Status</span>
    </div>
  )
}

// ---------- pagination ----------
/**
 * Previous / Next with "Page 2 of 5" and a page-size picker (20, 50, 100). Page changes go to the URL via the callbacks.
 * @param {{ list: ReturnType<import('./useTransactionsData.js').useTransactionPage>, onPage: (n: number) => void, onPageSize: (n: number) => void }} props
 */
export function Pagination({ list, onPage, onPageSize }) {
  const { page, pageSize, totalPages, hasNext, hasPrevious, isPlaceholderData, rows, total } = list
  const text = rangeText({ page, pageSize, shown: rows.length, count: total })
  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 md:flex-row md:items-center md:justify-between md:px-6">
      <p role="status" className="text-sm text-ink-700">{text}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-ink-700">
          <span>Rows per page</span>
          <select
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
            value={pageSize}
            onChange={(e) => onPageSize(Number(e.target.value))}
          >
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <nav aria-label="Pagination" className="flex items-center gap-2">
          <Button variant="outline" className="!px-3 !py-2" disabled={!hasPrevious || isPlaceholderData} onClick={() => onPage(page - 1)} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
          </Button>
          <span className="whitespace-nowrap text-sm font-semibold text-ink-700" aria-current="page">{totalPages ? `Page ${page} of ${totalPages}` : `Page ${page}`}</span>
          <Button variant="outline" className="!px-3 !py-2" disabled={!hasNext || isPlaceholderData} onClick={() => onPage(page + 1)} aria-label="Next page">
            Next <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </nav>
      </div>
    </div>
  )
}

/**
 * The results card. Every state is explicit: an invalid date range, skeleton while loading, error with Retry, "that page
 * does not exist" for a page past the end, an empty state that depends on whether filters are on, and rows with pagination.
 * @param {{ list: ReturnType<import('./useTransactionsData.js').useTransactionPage>, filters: object, onClear: () => void, onPage: (n: number) => void, onPageSize: (n: number) => void, onOpen: (tx: object) => void }} props
 */
export function TransactionResults({ list, filters, onClear, onPage, onPageSize, onOpen }) {
  const { rows, rangeError, isPending, isError, error, refetch, isFetching, isRefetching, isPlaceholderData, page } = list
  const filtered = hasActiveFilters(filters)
  const badPage = isError && error?.status === 404 && page > 1
  let body
  if (rangeError) {
    body = <EmptyState icon={ReceiptText} title="Check the date range" description="Choose a From date that is on or before the To date to see your transactions." action={<Button variant="outline" onClick={onClear}>Clear filters</Button>} />
  } else if (isPending) {
    body = <div className="p-5" aria-busy="true"><SkeletonRows rows={6} /></div>
  } else if (badPage) {
    body = <EmptyState icon={ReceiptText} title="That page doesn't exist" description="There are fewer pages of transactions than that. Go back to the first page." action={<Button variant="outline" onClick={() => onPage(1)}>Go to first page</Button>} />
  } else if (isError && rows.length === 0) {
    body = <ErrorState error={error} title="Couldn't load your transactions" onRetry={refetch} retrying={isFetching} />
  } else if (rows.length === 0) {
    body = filtered ? (
      <EmptyState icon={ReceiptText} title="No results for these filters" description="Try a different date range, direction or status." action={<Button variant="outline" onClick={onClear}>Clear filters</Button>} />
    ) : (
      <EmptyState icon={ReceiptText} title="No activity yet" description="Everything you send or receive will show up here." />
    )
  } else {
    body = (
      <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={isPlaceholderData || undefined}>
        <ColumnHeads />
        <ul className="divide-y divide-slate-100">{rows.map((tx) => <TransactionRow key={tx.key} tx={tx} onOpen={onOpen} />)}</ul>
      </div>
    )
  }

  return (
    <Card className="!p-0 overflow-hidden" aria-label="Transactions">
      {isError && rows.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-900">
          <span>We couldn't refresh your transactions. Showing what we last loaded.</span>
          <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={refetch} loading={isRefetching}>Retry</Button>
        </div>
      )}
      {body}
      {!rangeError && rows.length > 0 && <Pagination list={list} onPage={onPage} onPageSize={onPageSize} />}
    </Card>
  )
}

/** Header buttons: Refresh and Export. Export covers exactly the rows on screen (this page) and says so. */
export function TransactionActions({ list, onExport }) {
  const { rows, refetch, isFetching, rangeError } = list
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={() => refetch()} disabled={Boolean(rangeError)} loading={isFetching && !list.isPending} aria-label="Refresh transactions" className="!rounded-xl !border-slate-200 !bg-white !py-3 shadow-sm">
        {!isFetching && <RefreshCw className="h-4 w-4" aria-hidden="true" />} Refresh
      </Button>
      <Button
        variant="outline"
        onClick={onExport}
        disabled={rows.length === 0}
        title="Exports only the transactions on this page."
        className="!rounded-xl !border-royal !bg-white !py-3 !font-bold !text-royal-900 shadow-sm hover:!bg-blue-50"
      >
        <Download className="h-4 w-4" aria-hidden="true" /> Export this page{rows.length > 0 ? ` (${rows.length})` : ''}
      </Button>
    </div>
  )
}

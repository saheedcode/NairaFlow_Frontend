import { useMemo, useState } from 'react'
import { FileDown, ScrollText } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Card, HeaderWash, PageHeader } from '../components/dashboard/ui.jsx'
import { Button, ErrorState, Field, Skeleton } from '../components/ui/index.js'
import { usePageTitle } from '../hooks/usePageTitle.js'
import { downloadStatement, getStatement } from '../lib/api/wallet.js'
import { saveBlob } from '../lib/api/download.js'
import { formatNaira } from '../lib/money.js'

function daysBetween(from, to) {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000
}

function valueFor(value, key = '') {
  if (value === null || value === undefined) return '—'
  if (/kobo/i.test(key) && (typeof value === 'number' || /^\d+$/.test(String(value)))) return formatNaira(value)
  if (typeof value === 'object') return ''
  return String(value)
}

function moneyEntry(data, name) {
  const raw = data?.[`${name}_kobo`]
  return raw === undefined ? null : <span>{formatNaira(raw)}</span>
}

export default function Statement() {
  usePageTitle('Wallet statement')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [dates, setDates] = useState(null)
  const [dateError, setDateError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const query = useQuery({
    queryKey: ['nf', 'wallet', 'statement', dates],
    queryFn: ({ signal }) => getStatement(dates, { signal }),
    enabled: Boolean(dates),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  })

  const lines = useMemo(() => (Array.isArray(query.data?.lines) ? query.data.lines.filter((row) => row && typeof row === 'object' && !Array.isArray(row)) : []), [query.data])
  const columns = useMemo(() => [...new Set(lines.flatMap((row) => Object.keys(row)))], [lines])

  function submit(e) {
    e.preventDefault()
    if (!from || !to) {
      setDateError('Choose both a start date and an end date.')
      return
    }
    if (from > to) {
      setDateError('The start date must be on or before the end date.')
      return
    }
    if (daysBetween(from, to) >= 365) {
      setDateError('Choose a date range shorter than 365 days.')
      return
    }
    setDateError('')
    setDates({ date_from: from, date_to: to })
  }

  async function downloadCsv() {
    if (!dates || downloading) return
    setDownloading(true)
    setDownloadError('')
    try {
      const file = await downloadStatement(dates)
      saveBlob(file.blob, file.filename)
    } catch (error) {
      setDownloadError(error?.message || 'The statement could not be downloaded. Please try again.')
    } finally {
      setDownloading(false)
    }
  }

  const labels = [
    ['opening_balance', 'Opening balance'],
    ['closing_balance', 'Closing balance'],
    ['total_in', 'Total in'],
    ['total_out', 'Total out'],
  ]

  return (
    <div className="relative mx-auto max-w-[1280px] space-y-6">
      <HeaderWash />
      <PageHeader icon={ScrollText} title="Wallet statement" subtitle="Review the statement returned by your wallet service." />
      <Card>
        <form className="grid gap-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={submit} noValidate>
          <Field label="Start date" required error={query.error?.fields?.date_from}>
            {(props) => <input {...props} className="field w-full" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}
          </Field>
          <Field label="End date" required error={query.error?.fields?.date_to}>
            {(props) => <input {...props} className="field w-full" type="date" value={to} onChange={(e) => setTo(e.target.value)} />}
          </Field>
          <Button type="submit" className="self-end" disabled={query.isFetching}>Preview statement</Button>
          {(dateError || query.error?.fields?.date_from || query.error?.fields?.date_to) && (
            <p className="text-sm font-semibold text-red-700 sm:col-span-3" role="alert">
              {dateError || query.error?.fields?.date_from || query.error?.fields?.date_to}
            </p>
          )}
        </form>
      </Card>

      {query.isPending && dates && (
        <Card aria-busy="true"><Skeleton className="h-8 w-56" /><Skeleton className="mt-4 h-40 w-full" /><span role="status" className="sr-only">Loading statement…</span></Card>
      )}
      {query.isError && (
        <Card><ErrorState error={query.error} title="Couldn't load this statement" onRetry={() => query.refetch()} retrying={query.isFetching} /></Card>
      )}
      {query.data && (
        <Card>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-extrabold">Statement preview</h2>
              <p className="text-sm text-ink-500">{query.data.date_from || dates.date_from} to {query.data.date_to || dates.date_to} · {query.data.count ?? lines.length} lines</p>
            </div>
            <Button type="button" variant="outline" onClick={downloadCsv} loading={downloading} loadingText="Preparing download…">
              <FileDown className="mr-2 inline h-4 w-4" aria-hidden="true" /> Download CSV
            </Button>
          </div>
          {downloadError && <p role="alert" className="mt-3 text-sm text-red-700">{downloadError}</p>}
          {Number(query.data.count) >= 5000 && <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">This statement reached the 5,000-line limit. Use a shorter date range for more detail.</p>}
          <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {labels.map(([key, label]) => {
              const value = moneyEntry(query.data, key)
              return value ? <div key={key} className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-ink-500">{label}</dt><dd className="mt-1 font-bold">{value}</dd></div> : null
            })}
            {query.data.count !== undefined && <div className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-ink-500">Transactions</dt><dd className="mt-1 font-bold">{String(query.data.count)}</dd></div>}
          </dl>
          {lines.length > 0 ? (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead><tr>{columns.map((column) => <th key={column} scope="col" className="border-b px-3 py-2 font-bold">{column.replace(/_/g, ' ')}</th>)}</tr></thead>
                <tbody>{lines.map((row, i) => <tr key={String(row.id ?? row.reference ?? i)}>{columns.map((column) => <td key={column} className="border-b px-3 py-2">{valueFor(row[column], column)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          ) : <p className="mt-5 text-sm text-ink-500">No statement lines were returned for this date range.</p>}
        </Card>
      )}
    </div>
  )
}

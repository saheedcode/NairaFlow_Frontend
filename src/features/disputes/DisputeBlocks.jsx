import { useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleAlert, CircleCheck, Clock, FileUp, Flag, Info, Loader2, MessageSquare, RotateCcw, ShieldCheck, X } from 'lucide-react'
import { Button, EmptyState, ErrorState, SkeletonRows } from '../../components/ui/index.js'
import { Card, CardTitle } from '../../components/dashboard/ui.jsx'
import StatusPill from '../../components/ui/StatusPill.jsx'
import { formatNaira } from '../../lib/money.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { statusLabel } from '../../lib/statuses.js'
import { typeLabel } from '../dashboard/adapters.js'
import { detailPath } from '../transactions/TransactionsBlocks.jsx'
import { DESCRIPTION_MAX, DISPUTE_STATUS_INFO, disputeDetailPath, disputeStatusLabel, mapServerFields, reasonsFor, slaText, validateReport } from './adapters.js'

// ---------- timeline (moved from the old transaction detail page; deleted with the dispute screens in Part 37) ----------
export function StatusTimeline({ events }) {
  return (
    <Card className="!p-5">
      <CardTitle icon={Clock}>Status timeline</CardTitle>
      {events.length === 0 ? (
        <p className="mt-3 text-sm text-ink-500">No status history is available for this transaction yet.</p>
      ) : (
        <ol className="mt-4 space-y-4" aria-label="Status history">
          {events.map((e, i) => {
            const last = i === events.length - 1
            return (
              <li key={e.key} className="flex gap-3" aria-current={last ? 'step' : undefined}>
                <span className="flex flex-col items-center">
                  <span className={`mt-1 grid h-5 w-5 place-items-center rounded-full ${last ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-600'}`}><CircleCheck className="h-3.5 w-3.5" aria-hidden="true" /></span>
                  {!last && <span className="mt-1 w-px flex-1 bg-slate-200" aria-hidden="true" />}
                </span>
                <span className="min-w-0 pb-1">
                  <span className="block font-bold">{statusLabel(e.status)}</span>
                  {e.at && <span className="block text-xs text-ink-500">{formatLagosDateTime(e.at)}</span>}
                  {e.message && <span className="mt-0.5 block break-words text-sm text-ink-700">{e.message}</span>}
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}

// ---------- small pieces ----------
export const DisputeStatusPill = ({ status }) => <StatusPill status={status}>{disputeStatusLabel(status)}</StatusPill>

const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-ink outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15'

/** What to expect. Timelines come from the backend's settings; without them the text carries no number. */
export function ExpectationsCard({ slaHours }) {
  const when = slaText(slaHours)
  return (
    <Card className="!p-5" data-testid="expectations">
      <CardTitle icon={Info}>What happens next</CardTitle>
      <ul className="mt-3 space-y-2 text-sm text-ink-700">
        <li className="flex gap-2"><RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" aria-hidden="true" /><span>A transfer that fails is returned to your wallet <strong>automatically</strong>. You only need to report a problem if that has not happened or something else is wrong.</span></li>
        <li className="flex gap-2"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /><span>{when ? <>We aim to resolve reports <strong>{when}</strong>.</> : 'We will update the status here as soon as we have news.'} You will also get a notification whenever the status changes.</span></li>
        <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /><span>One report per transaction is enough. Submitting again does not make it faster.</span></li>
      </ul>
    </Card>
  )
}

/** The transaction being reported (read-only: it came from the link). */
export function TransactionSummary({ tx }) {
  const rows = [
    ['Reference', tx.reference],
    ['Type', typeLabel(tx.type)],
    ['Amount', tx.amountKobo === null ? '—' : formatNaira(tx.amountKobo)],
    ['Date', formatLagosDateTime(tx.createdAt) || '—'],
  ]
  return (
    <Card className="!p-5" data-testid="tx-summary">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle icon={Flag}>Transaction</CardTitle>
        <StatusPill status={tx.status} />
      </div>
      <dl className="mt-3 divide-y divide-slate-100 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 py-2"><dt className="text-ink-500">{k}</dt><dd className="min-w-0 break-words text-right font-bold">{v}</dd></div>
        ))}
      </dl>
      <Link to={detailPath(tx.reference)} className="mt-2 inline-block text-sm font-bold text-royal hover:underline">View full receipt</Link>
    </Card>
  )
}

// ---------- attachment ----------
function AttachmentPicker({ attachment, error }) {
  const inputRef = useRef(null)
  const id = useId()
  const { status, progress, name, message } = attachment
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-bold text-ink-700">Proof <span className="font-medium text-ink-500">(optional)</span></label>
      <p id={`${id}-hint`} className="mb-2 text-xs text-ink-500">A screenshot, bank alert or PDF helps us resolve this faster. JPG, PNG or PDF, up to 5 MB. Only you and our support team can open it.</p>
      <input
        id={id}
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        aria-describedby={`${id}-hint`}
        disabled={status === 'uploading'}
        className="block w-full text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-sm file:font-bold file:text-royal"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) attachment.choose(file)
          e.target.value = '' // picking the same file again must fire onChange
        }}
      />
      {status === 'uploading' && (
        <div className="mt-2" role="status" aria-live="polite">
          <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} /></div>
          <p className="mt-1 text-xs text-ink-500">Uploading {name}… {progress}%</p>
        </div>
      )}
      {status === 'done' && (
        <p role="status" className="mt-2 flex items-center gap-2 text-sm font-semibold text-brand-700">
          <FileUp className="h-4 w-4" aria-hidden="true" /> <span className="min-w-0 break-all">{name}</span> attached
          <button type="button" onClick={attachment.remove} className="ml-1 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-50"><X className="h-3.5 w-3.5" aria-hidden="true" /> Remove</button>
        </p>
      )}
      {(status === 'error' && message) && <p role="alert" className="mt-2 text-xs font-semibold text-red-600">{message}</p>}
      {error && <p role="alert" className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  )
}

// ---------- the form ----------
/**
 * @param {{ tx: object, attachment: object, busy: boolean, error: any, onSubmit: (v: object) => void }} props
 * `error` is the last ApiError (server messages and field errors are shown here). Nothing is submitted until the
 * client-side checks pass; the backend re-checks everything.
 */
export function ReportForm({ tx, attachment, busy, error, onSubmit }) {
  const [reason, setReason] = useState('')
  const [description, setDescription] = useState('')
  const [errors, setErrors] = useState({})
  const descId = useId()
  const reasons = reasonsFor(tx)
  const server = mapServerFields(error?.fields)
  const shown = { ...server, ...errors }
  const topError = error && !Object.keys(server).length ? error.message : ''

  function submit(e) {
    e.preventDefault()
    if (busy || attachment.uploading) return
    const problems = validateReport({ reason, description })
    setErrors(problems)
    if (Object.keys(problems).length) return
    onSubmit({ transaction: tx.reference, reason, description, attachmentPublicId: attachment.publicId })
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6" aria-label="Report a problem" data-testid="report-form">
      <fieldset className="space-y-2" aria-describedby={shown.reason ? `${descId}-reason-err` : undefined}>
        <legend className="mb-2 text-sm font-bold text-ink-700">What went wrong? <span aria-hidden="true" className="text-red-600">*</span></legend>
        {reasons.map((r) => (
          <label key={r.value} className={`flex cursor-pointer gap-3 rounded-2xl p-3.5 ring-1 transition ${reason === r.value ? 'bg-brand-50 ring-brand-300' : 'bg-white ring-slate-200 hover:bg-slate-50'}`}>
            <input
              type="radio"
              name="reason"
              value={r.value}
              checked={reason === r.value}
              disabled={busy}
              onChange={() => {
                setReason(r.value)
                setErrors((x) => ({ ...x, reason: undefined }))
              }}
              className="mt-1 h-4 w-4 accent-brand-600"
            />
            <span className="min-w-0 text-sm">
              <span className="block font-bold text-royal-900">{r.label}{r.suggested && <span className="ml-2 rounded-md bg-brand-100 px-1.5 py-0.5 text-[11px] font-bold text-brand-700">Suggested</span>}</span>
              {r.hint && <span className="block text-xs text-ink-500">{r.hint}</span>}
            </span>
          </label>
        ))}
        {shown.reason && <p id={`${descId}-reason-err`} role="alert" className="text-xs font-semibold text-red-600">{shown.reason}</p>}
      </fieldset>

      <div>
        <label htmlFor={descId} className="mb-2 block text-sm font-bold text-ink-700">Describe the problem <span aria-hidden="true" className="text-red-600">*</span></label>
        <textarea
          id={descId}
          rows={5}
          value={description}
          maxLength={DESCRIPTION_MAX + 200}
          disabled={busy}
          required
          aria-required="true"
          aria-invalid={shown.description ? true : undefined}
          aria-describedby={`${descId}-count${shown.description ? ` ${descId}-err` : ''}`}
          placeholder="For example: I was debited at 2:15pm but my friend has not received the money."
          onChange={(e) => {
            setDescription(e.target.value)
            setErrors((x) => ({ ...x, description: undefined }))
          }}
          className={`${inputCls} resize-y ${shown.description ? '!border-red-400' : ''}`}
        />
        <p id={`${descId}-count`} className="mt-1 text-right text-xs text-ink-500">{description.trim().length}/{DESCRIPTION_MAX}</p>
        {shown.description && <p id={`${descId}-err`} role="alert" className="text-xs font-semibold text-red-600">{shown.description}</p>}
      </div>

      <AttachmentPicker attachment={attachment} error={shown.attachment} />

      {(topError || shown.transaction) && (
        <p role="alert" className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{shown.transaction || topError}</p>
      )}

      <Button type="submit" loading={busy} loadingText="Sending your report…" disabled={attachment.uploading} className="w-full sm:w-auto">Submit report</Button>
    </form>
  )
}

// ---------- outcomes of a submit ----------
export function ConfirmingCard({ onCheck, checking }) {
  return (
    <Card className="!p-6" data-testid="report-confirming">
      <div role="status" aria-live="polite" className="flex gap-3">
        <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-royal motion-reduce:animate-none" aria-hidden="true" />
        <div className="text-sm">
          <p className="text-base font-extrabold text-royal-900">Confirming your report</p>
          <p className="mt-1 text-ink-700">We could not confirm whether your report went through, so we are checking now. Please do not submit it again: it will not create a duplicate.</p>
          <Button variant="outline" className="mt-3 !px-3 !py-1.5 text-xs" onClick={onCheck} loading={checking}>Check again</Button>
        </div>
      </div>
    </Card>
  )
}

/** `dispute` is the backend's record (from the create response or from the list). */
export function ReportReceived({ dispute, replayed, existing, slaHours }) {
  const when = slaText(dispute?.slaHours || slaHours)
  return (
    <Card className="!p-6" data-testid={existing ? 'report-existing' : 'report-success'}>
      <div role="status" className="flex flex-col items-center text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-brand-600"><CircleCheck className="h-7 w-7" aria-hidden="true" /></span>
        <h2 className="mt-4 text-xl font-extrabold text-royal-900">{existing ? 'You already reported this' : 'Report received'}</h2>
        <p className="mt-1 max-w-md text-sm text-ink-700">
          {existing
            ? 'A report for this transaction is already open, so we do not need another one. You can follow it here.'
            : replayed
              ? 'Your report had already been received. We have not created a second one.'
              : `Thank you. We will look into it${when ? ` ${when}` : ''} and keep you updated here and by notification.`}
        </p>
        {dispute && (
          <p className="mt-3 text-sm">Report <span className="font-mono font-bold" data-testid="dispute-reference">{dispute.reference}</span> · <DisputeStatusPill status={dispute.status} /></p>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {dispute && <Link to={disputeDetailPath(dispute.reference)} className="btn-primary">View report</Link>}
          <Link to="/dashboard/transactions" className="btn-outline">Back to transactions</Link>
        </div>
      </div>
    </Card>
  )
}

// ---------- list ----------
export function DisputeRow({ d }) {
  return (
    <li>
      <Link to={disputeDetailPath(d.reference)} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 transition hover:bg-slate-50/60">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold text-royal-900">{d.reasonLabel || 'Report'}</span>
          <span className="block text-xs text-ink-500">
            <span className="font-mono">{d.reference}</span>
            {d.transactionReference && <> · Transaction <span className="font-mono">{d.transactionReference}</span></>}
          </span>
          <span className="block text-xs text-ink-500">{formatLagosDateTime(d.createdAt)}</span>
        </span>
        {d.amountKobo !== null && <span className="whitespace-nowrap text-sm font-extrabold">{formatNaira(d.amountKobo)}</span>}
        <DisputeStatusPill status={d.status} />
      </Link>
    </li>
  )
}

export const DisputeListSkeleton = () => <Card className="!p-5"><SkeletonRows rows={4} /></Card>

export function NoDisputes({ filtered }) {
  return (
    <Card>
      <EmptyState
        icon={Flag}
        title={filtered ? 'No reports with this status' : 'No reports yet'}
        description={filtered ? 'Try another status, or show all your reports.' : 'If something goes wrong with a transaction, open it and choose “Report a problem”.'}
        action={<Link to="/dashboard/transactions" className="btn-primary">View transactions</Link>}
      />
    </Card>
  )
}

export const DisputeListError = ({ error, onRetry, retrying }) => <Card><ErrorState error={error} title="Couldn't load your reports" onRetry={onRetry} retrying={retrying} /></Card>

// ---------- detail ----------
const NOTICE = {
  refunded: 'bg-brand-50 text-brand-900 ring-brand-100',
  rejected: 'bg-red-50 text-red-800 ring-red-100',
  escalated: 'bg-amber-50 text-amber-900 ring-amber-100',
  open: 'bg-blue-50 text-blue-900 ring-blue-100',
}

/** Plain-language line for the current backend status, plus the refund link once refunded. */
export function DisputeNotice({ dispute }) {
  const info = DISPUTE_STATUS_INFO[dispute.status]
  const tone = NOTICE[dispute.status] || NOTICE.open
  return (
    <div role="status" className={`flex gap-3 rounded-2xl p-4 text-sm ring-1 ${tone}`} data-testid="dispute-notice">
      <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-extrabold">{disputeStatusLabel(dispute.status)}</p>
        <p className="mt-1">{info?.note || 'We will update this report as soon as we have news.'}</p>
        {dispute.status === 'refunded' && (
          <p className="mt-1" data-testid="refund-link">
            {dispute.refundReference
              ? <>Refund transaction: <Link to={detailPath(dispute.refundReference)} className="font-bold underline">{dispute.refundReference}</Link></>
              : 'Your refund is in your wallet.'}
          </p>
        )}
        {dispute.resolutionNote && <p className="mt-1 break-words">{dispute.resolutionNote}</p>}
      </div>
    </div>
  )
}

export function DisputeSummary({ dispute }) {
  const rows = [
    ['Report', dispute.reference],
    ['Reason', dispute.reasonLabel],
    ['Opened', formatLagosDateTime(dispute.createdAt) || '—'],
    dispute.updatedAt && ['Last update', formatLagosDateTime(dispute.updatedAt)],
    dispute.amountKobo !== null && ['Amount', formatNaira(dispute.amountKobo)],
  ].filter(Boolean)
  return (
    <Card className="!p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle icon={Flag}>Your report</CardTitle>
        <DisputeStatusPill status={dispute.status} />
      </div>
      <dl className="mt-3 divide-y divide-slate-100 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 py-2"><dt className="text-ink-500">{k}</dt><dd className="min-w-0 break-words text-right font-bold">{v}</dd></div>
        ))}
        {dispute.transactionReference && (
          <div className="flex items-baseline justify-between gap-4 py-2"><dt className="text-ink-500">Transaction</dt><dd className="min-w-0 break-words text-right font-bold"><Link to={detailPath(dispute.transactionReference)} className="text-royal underline">{dispute.transactionReference}</Link></dd></div>
        )}
      </dl>
      {dispute.description && <p className="mt-3 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm text-ink-700" data-testid="dispute-description">{dispute.description}</p>}
    </Card>
  )
}

export function MessagesCard({ messages }) {
  if (!messages.length) return null
  return (
    <Card className="!p-5">
      <CardTitle icon={MessageSquare}>Messages from support</CardTitle>
      <ul className="mt-3 space-y-3" aria-label="Messages">
        {messages.map((m) => (
          <li key={m.key} className={`rounded-2xl p-3 text-sm ${m.fromSupport ? 'bg-blue-50 text-royal-900' : 'bg-slate-50 text-ink-700'}`}>
            <p className="text-xs font-bold text-ink-500">{m.fromSupport ? 'NairaFlow support' : 'You'}{m.at ? ` · ${formatLagosDateTime(m.at)}` : ''}</p>
            <p className="mt-1 whitespace-pre-wrap break-words">{m.body}</p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

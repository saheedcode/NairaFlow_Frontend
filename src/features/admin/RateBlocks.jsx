import { useState } from 'react'
import { ArrowRight, CircleCheck, History, Percent, Settings2 } from 'lucide-react'
import { Card, CardTitle } from '../../components/dashboard/ui.jsx'
import { Button, ConfirmDialog, EmptyState, Field, Skeleton } from '../../components/ui/index.js'
import { useToast } from '../../components/ui/Toast.jsx'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { formatLagosDateTime } from '../../lib/dates.js'
import { RATE_ERRORS, bpsToPercentText, formatBps, isForbidden, parsePercentToBps, rateLimits } from './adapters.js'
import { AdminErrorState, NotAuthorised } from './AdminShared.jsx'
import { useCommissionHistory, useUpdateCommissionRate } from './useAdminData.js'

const REASON_MIN = 5
const REASON_MAX = 500

/** The current rate, in big type, with who changed it last. Everything is the backend's value. */
export function CurrentRate({ rule }) {
  const { min, max } = rateLimits(rule)
  return (
    <Card aria-label="Current commission rate">
      <CardTitle icon={Percent}>Current commission rate</CardTitle>
      <p className="mt-4 text-5xl font-extrabold tracking-tight text-royal-900" data-testid="current-rate">{rule.bps === null ? '—' : formatBps(rule.bps)}</p>
      {rule.bps !== null && <p className="mt-1 text-sm text-ink-500">{rule.bps} basis points</p>}
      <dl className="mt-4 space-y-1 text-sm text-ink-700">
        <div className="flex flex-wrap gap-x-2"><dt className="text-ink-500">Allowed range:</dt><dd className="font-semibold">{formatBps(min)} to {formatBps(max)}</dd></div>
        {rule.updatedAt && <div className="flex flex-wrap gap-x-2"><dt className="text-ink-500">Last changed:</dt><dd className="font-semibold">{formatLagosDateTime(rule.updatedAt)}{rule.updatedBy ? ` by ${rule.updatedBy}` : ''}</dd></div>}
        {rule.reason && <div className="flex flex-wrap gap-x-2"><dt className="text-ink-500">Reason:</dt><dd className="min-w-0 break-words font-semibold">{rule.reason}</dd></div>}
      </dl>
    </Card>
  )
}

/**
 * Change the rate. Validation is local and instant (valid %, inside the allowed range, different from today, a reason);
 * the backend still validates and its field errors land on the same fields. "Review change" opens a confirm dialog that
 * shows old -> new and the reason; only "Confirm" sends the PATCH.
 */
export function RateEditor({ rule }) {
  const toast = useToast()
  const mutation = useUpdateCommissionRate(rule.key)
  const [text, setText] = useState('')
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [serverFields, setServerFields] = useState({})
  const [serverError, setServerError] = useState(null)
  const [saved, setSaved] = useState(null) // the rate the backend confirmed, shown until the next edit

  const limits = rateLimits(rule)
  const parsed = parsePercentToBps(text, limits)
  const trimmedReason = reason.trim()
  const errors = {}
  if (parsed.error) errors.rate = parsed.error === 'too_small' ? `The minimum allowed rate is ${formatBps(limits.min)}.` : parsed.error === 'too_large' ? `The maximum allowed rate is ${formatBps(limits.max)}.` : RATE_ERRORS[parsed.error]
  else if (rule.bps !== null && parsed.bps === rule.bps) errors.rate = `The rate is already ${formatBps(rule.bps)}. Enter a different rate.`
  if (trimmedReason.length < REASON_MIN) errors.reason = `Give a reason (at least ${REASON_MIN} characters). It is recorded in the audit log.`
  const showRate = (touched || text !== '') && (errors.rate || serverFields.value)
  const showReason = touched && (errors.reason || serverFields.reason)
  const valid = !errors.rate && !errors.reason

  const edit = (setter) => (e) => {
    setter(e.target.value)
    setServerFields({})
    setServerError(null)
    setSaved(null)
  }

  function review(e) {
    e.preventDefault()
    setTouched(true)
    if (valid) setConfirming(true)
  }

  function confirm() {
    mutation.mutate(
      { bps: parsed.bps, reason: trimmedReason },
      {
        onSuccess: () => {
          setConfirming(false)
          setSaved(parsed.bps)
          setText('')
          setReason('')
          setTouched(false)
          toast.success(`Commission rate changed to ${formatBps(parsed.bps)}.`)
        },
        onError: (error) => {
          setConfirming(false)
          const f = error?.fields || {}
          if (f.value || f.reason || f.bps || f.rate) setServerFields({ value: f.value || f.bps || f.rate, reason: f.reason })
          else setServerError(error)
        },
      }
    )
  }

  return (
    <Card aria-label="Change commission rate">
      <CardTitle icon={Settings2}>Change the rate</CardTitle>
      <p className="mt-1 text-sm text-ink-500">The new rate applies to transfers made after you save. Every change needs a reason and is written to the audit log.</p>

      {saved !== null && (
        <p role="status" data-testid="rate-saved" className="mt-4 flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-sm font-semibold text-brand-700">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Commission rate is now {formatBps(saved)}. The change was recorded in the audit log.</span>
        </p>
      )}
      {serverError && (isForbidden(serverError) ? <NotAuthorised className="!py-6" /> : <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{getErrorMessage(serverError)}</p>)}

      <form onSubmit={review} noValidate className="mt-5 space-y-4">
        <Field label="New rate" required error={showRate || undefined} hint={`Percent, up to 2 decimals. Allowed: ${formatBps(limits.min)} to ${formatBps(limits.max)}.`}>
          {(p) => (
            <div className={`field ${showRate ? '!border-red-400' : ''}`}>
              <input {...p} inputMode="decimal" autoComplete="off" placeholder={rule.bps !== null ? bpsToPercentText(rule.bps) : '5'} value={text} onChange={edit(setText)} onBlur={() => setTouched(true)} />
              <span className="shrink-0 font-bold text-ink-500" aria-hidden="true">%</span>
            </div>
          )}
        </Field>
        <Field label="Reason for the change" required error={showReason || undefined}>
          {(p) => (
            <textarea {...p} rows={3} maxLength={REASON_MAX} value={reason} onChange={edit(setReason)} onBlur={() => setTouched(true)} placeholder="e.g. Pricing review approved by finance, ref FIN-2026-14" className={`w-full rounded-xl border bg-white px-4 py-3 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 ${showReason ? 'border-red-400' : 'border-slate-200'}`} />
          )}
        </Field>
        <Button type="submit" disabled={mutation.isPending}>Review change</Button>
      </form>

      <ConfirmDialog
        open={confirming}
        title="Change the commission rate?"
        description="This affects every customer's transfer fee from now on."
        confirmLabel="Confirm change"
        onConfirm={confirm}
        onCancel={() => setConfirming(false)}
        loading={mutation.isPending}
      >
        <div className="rounded-2xl bg-slate-50 p-4" data-testid="confirm-change">
          <p className="flex flex-wrap items-center gap-2 text-2xl font-extrabold text-royal-900">
            <span aria-label="Old rate">{formatBps(rule.bps)}</span>
            <ArrowRight className="h-5 w-5 text-ink-500" aria-hidden="true" />
            <span aria-label="New rate">{parsed.bps === null ? '—' : formatBps(parsed.bps)}</span>
          </p>
          <p className="mt-3 text-xs font-bold uppercase tracking-wide text-ink-500">Reason</p>
          <p className="break-words text-sm text-ink-700">{trimmedReason}</p>
        </div>
      </ConfirmDialog>
    </Card>
  )
}

/** Read-only list of earlier changes, from the audit log. Rendered as plain text only. */
export function RateHistory({ ruleKey }) {
  const q = useCommissionHistory(ruleKey)
  let body
  if (q.isPending) body = <div className="space-y-3" aria-busy="true"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
  else if (q.unavailable) body = <p className="text-sm text-ink-500">The change history isn't available from the server yet.</p>
  else if (q.isError) body = <AdminErrorState error={q.error} title="Couldn't load the change history" onRetry={() => q.refetch()} retrying={q.isFetching} />
  else if (q.changes.length === 0) body = <EmptyState icon={History} title="No earlier changes" description="Changes to the commission rate will be listed here." className="!py-6" />
  else {
    body = (
      <ol className="divide-y divide-slate-100">
        {q.changes.map((c) => (
          <li key={c.key} className="py-3">
            <p className="flex flex-wrap items-center gap-2 font-extrabold">
              <span>{c.fromBps === null ? '—' : formatBps(c.fromBps)}</span>
              <ArrowRight className="h-4 w-4 text-ink-500" aria-hidden="true" />
              <span>{c.toBps === null ? '—' : formatBps(c.toBps)}</span>
            </p>
            <p className="text-xs text-ink-500">{formatLagosDateTime(c.at)}{c.actor ? ` · ${c.actor}` : ''}</p>
            {c.reason && <p className="mt-1 break-words text-sm text-ink-700">{c.reason}</p>}
          </li>
        ))}
      </ol>
    )
  }
  return (
    <Card aria-label="Rate change history">
      <CardTitle icon={History}>Previous changes</CardTitle>
      <div className="mt-3">{body}</div>
    </Card>
  )
}

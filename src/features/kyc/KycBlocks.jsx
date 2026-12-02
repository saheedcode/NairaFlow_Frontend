import { Link } from 'react-router-dom'
import { Building2, Check, CircleAlert, Clock, Lock } from 'lucide-react'
import { Card, CardTitle } from '../../components/dashboard/ui.jsx'
import { formatNaira } from '../../lib/money.js'
import { formatLagosDateTime as formatDateTime } from '../../lib/dates.js'
import { TIER_INFO, isApprovedStatus, isPendingStatus, isRejectedStatus, reviewLabel, stepPath } from './adapters.js'

const STATE_TEXT = { complete: 'Completed', review: 'Under review', rejected: 'Needs attention', current: 'Next step', locked: 'Locked' }
const STATE_STYLE = {
  complete: 'bg-brand-600 text-white',
  review: 'bg-amber-100 text-amber-800',
  rejected: 'bg-red-100 text-red-700',
  current: 'bg-royal text-white',
  locked: 'bg-slate-100 text-ink-500',
}
const STATE_ICON = { complete: Check, review: Clock, rejected: CircleAlert, current: null, locked: Lock }

/** Progress stepper. State is text and icon, never colour alone. */
export function KycStepper({ tiers }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Verification progress">
      {tiers.map((t) => {
        const Icon = STATE_ICON[t.state]
        return (
          <li key={t.tier} className="text-center" aria-current={t.state === 'current' ? 'step' : undefined}>
            <span className={`mx-auto grid h-10 w-10 place-items-center rounded-full text-sm font-extrabold ${STATE_STYLE[t.state]}`}>{Icon ? <Icon className="h-5 w-5" aria-hidden="true" /> : t.tier}</span>
            <p className="mt-1.5 text-sm font-bold text-royal-900">Tier {t.tier}</p>
            <p className="text-xs text-ink-500">{STATE_TEXT[t.state]}</p>
          </li>
        )
      })}
    </ol>
  )
}

function LimitLine({ label, kobo }) {
  if (kobo === null || kobo === undefined) return null
  return <li>{label}: <span className="font-bold text-ink-700">{formatNaira(kobo)}</span></li>
}

/** What a tier unlocks and what it needs, with backend limits when it provides them. */
export function TierCard({ tier }) {
  const info = TIER_INFO[tier.tier]
  const when = tier.submission?.submittedAt ? formatDateTime(tier.submission.submittedAt) : ''
  return (
    <Card data-testid={`tier-card-${tier.tier}`} aria-labelledby={`tier-${tier.tier}-title`} className={tier.state === 'locked' ? 'opacity-80' : ''}>
      <CardTitle action={<span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATE_STYLE[tier.state]}`}>{STATE_TEXT[tier.state]}</span>}>
        <span id={`tier-${tier.tier}-title`}>Tier {tier.tier}: {info.short}</span>
      </CardTitle>
      <p className="mt-2 text-sm text-ink-700">{info.unlocks}</p>
      <ul className="mt-2 space-y-0.5 text-xs text-ink-500">
        <LimitLine label="Daily limit" kobo={tier.dailyLimitKobo} />
        <LimitLine label="Max wallet balance" kobo={tier.maxBalanceKobo} />
        <LimitLine label="Per transaction" kobo={tier.perTransactionKobo} />
      </ul>
      {tier.state !== 'complete' && (
        <>
          <p className="mt-3 text-xs font-bold uppercase tracking-wide text-ink-500">You'll need</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink-700">{info.needs.map((n) => <li key={n}>{n}</li>)}</ul>
        </>
      )}
      {tier.state === 'review' && (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="status">
          Your documents are under review{when ? <> (submitted {when})</> : null}. We'll notify you as soon as there's a decision. You can't edit them meanwhile.
        </p>
      )}
      {tier.state === 'rejected' && (
        <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
          <p className="font-bold">We couldn't approve this step.</p>
          {tier.submission?.reason && <p className="mt-0.5">Reason: {tier.submission.reason}</p>}
        </div>
      )}
      {(tier.state === 'current' || tier.state === 'rejected') && (
        <Link to={stepPath(tier.step)} className="btn-primary mt-4 inline-flex">{tier.state === 'rejected' ? 'Fix and resubmit' : `Start Tier ${tier.tier}`}</Link>
      )}
    </Card>
  )
}

/** Merchant-only corporate verification state + entry point. */
export function BusinessCard({ business }) {
  const status = business?.status || ''
  const pending = isPendingStatus(status)
  const approved = isApprovedStatus(status)
  const rejected = isRejectedStatus(status)
  return (
    <Card data-testid="business-kyc-card" aria-labelledby="biz-title">
      <CardTitle icon={Building2} action={<span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-ink-700">{reviewLabel(status)}</span>}><span id="biz-title">Business verification</span></CardTitle>
      <p className="mt-2 text-sm text-ink-700">Merchant accounts also verify the business: CAC registration, tax ID and a director's BVN or NIN.</p>
      {business?.submittedAt && pending && <p className="mt-2 text-sm text-amber-900" role="status">Under review since {formatDateTime(business.submittedAt)}. We'll notify you of the decision.</p>}
      {rejected && <p className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">We couldn't approve your business details.{business.reason ? ` Reason: ${business.reason}` : ''}</p>}
      {approved ? <p className="mt-2 text-sm font-bold text-brand-700">Your business is verified.</p> : !pending && <Link to={stepPath('business')} className="btn-primary mt-4 inline-flex">{rejected ? 'Fix and resubmit' : 'Verify my business'}</Link>}
    </Card>
  )
}

import { ShieldCheck } from 'lucide-react'

/** "Tier 2" chip. Text, not colour alone. Renders nothing until the tier is known. */
export default function KycTierChip({ tier, className = '' }) {
  if (tier === null || tier === undefined) return null
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-bold text-brand-700 ${className}`} title="Your verification tier decides your limits">
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> KYC Tier {tier}
    </span>
  )
}

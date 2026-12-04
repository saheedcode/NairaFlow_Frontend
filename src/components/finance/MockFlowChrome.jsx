import { Check, FlaskConical, ShieldCheck } from 'lucide-react'

export default function MockFlowChrome({ current = 1, steps = ['Details', 'Review', 'Confirm'] }) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-brand-50 p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-royal shadow-sm"><FlaskConical className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold text-royal-900">Demo mode · mock transaction</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-500">This flow uses local sample data only. No real money, bank, or payment provider is involved.</p>
        </div>
        <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
      </div>
      <nav aria-label="Transaction steps" className="rounded-2xl border border-slate-100 bg-white px-4 py-4 shadow-soft sm:px-6">
        <ol className="flex items-center">
          {steps.map((step, index) => {
            const number = index + 1
            const complete = number < current
            const active = number === current
            return (
              <li key={step} className={`flex min-w-0 items-center ${index < steps.length - 1 ? 'flex-1' : ''}`}>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={`grid h-8 w-8 place-items-center rounded-full text-xs font-black ${complete ? 'bg-brand-600 text-white' : active ? 'bg-royal-900 text-white ring-4 ring-blue-100' : 'bg-slate-100 text-ink-500'}`}>
                    {complete ? <Check className="h-4 w-4" aria-hidden="true" /> : number}
                  </span>
                  <span className={`hidden text-xs font-bold sm:block ${active || complete ? 'text-royal-900' : 'text-ink-400'}`}>{step}</span>
                </div>
                {index < steps.length - 1 && <span className={`mx-3 h-px flex-1 ${complete ? 'bg-brand-500' : 'bg-slate-200'}`} aria-hidden="true" />}
              </li>
            )
          })}
        </ol>
      </nav>
    </div>
  )
}

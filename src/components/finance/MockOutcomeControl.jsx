import { FlaskConical } from 'lucide-react'

export default function MockOutcomeControl({ value, onChange }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-royal shadow-sm"><FlaskConical className="h-4 w-4" /></span>
        <span><strong className="block text-sm text-ink-800">Mock result</strong><span className="mt-0.5 block text-xs text-ink-500">Choose a simulated outcome to test the flow.</span></span>
      </div>
      <select aria-label="Choose mock transaction outcome" value={value} onChange={(event) => onChange(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-ink-700 outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10">
        <option value="successful">Successful</option>
        <option value="failed">Failed (no debit)</option>
      </select>
    </div>
  )
}

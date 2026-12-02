import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { copyToClipboard } from '../../lib/clipboard.js'

/** Copy-to-clipboard icon button with fallback for insecure contexts. `onResult(ok)` lets callers show a toast. */
export default function CopyButton({ value, label = 'Copy', onResult, className = '' }) {
  const [state, setState] = useState('idle') // idle | copied | failed
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    const ok = await copyToClipboard(value)
    setState(ok ? 'copied' : 'failed')
    onResult?.(ok)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 1800)
  }

  const text = state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={state === 'idle' ? `${label} ${value}` : text}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-royal hover:bg-blue-50 ${className}`}
    >
      {state === 'copied' ? <Check className="h-4 w-4 text-brand-600" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      <span aria-live="polite">{text}</span>
    </button>
  )
}

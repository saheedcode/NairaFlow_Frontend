import { Component } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'

const CHUNK_RE = /dynamically imported module|Loading chunk|Importing a module script failed|ChunkLoadError/i
/** A lazy route failed to download: almost always a new deploy replaced the old hashed files. */
export const isChunkError = (e) => CHUNK_RE.test(`${e?.name ?? ''} ${e?.message ?? ''}`)

function newReference() {
  try {
    return crypto.randomUUID().slice(0, 8)
  } catch {
    return Math.random().toString(36).slice(2, 10)
  }
}

/**
 * Friendly crash screen. Deliberately uses no router hooks and no app state so it still works when it wraps the
 * whole app. Never shows the raw error text; shows a short reference support can search the logs for.
 */
export function ErrorFallback({ error, reference, variant = 'page', onRetry }) {
  const chunk = isChunkError(error)
  const title = chunk ? 'A new version is available' : 'Something went wrong'
  const body = chunk
    ? 'NairaFlow was updated while you were using it. Reload to get the latest version.'
    : 'We hit an unexpected problem showing this page. Your money and account are not affected. Reload and try again.'
  const wrap = variant === 'page' ? 'grid min-h-screen place-items-center bg-[#f5f8fd] px-4' : 'grid place-items-center px-4 py-16'
  return (
    <div className={wrap}>
      <div role="alert" className="max-w-md rounded-3xl bg-white p-8 text-center shadow-card">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-red-50 text-red-600">
          <TriangleAlert className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-royal-900">{title}</h1>
        <p className="mt-2 text-sm text-ink-700">{body}</p>
        {reference && <p className="mt-2 text-xs text-ink-400">Ref: {reference}</p>}
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Reload
          </button>
          {onRetry && !chunk && (
            <button type="button" className="btn-outline" onClick={onRetry}>Try again</button>
          )}
          {variant === 'page' && <a href="/" className="btn-outline">Go to home</a>}
        </div>
      </div>
    </div>
  )
}

/**
 * Catches render errors below it. `resetKey` (e.g. the pathname) clears the error when it changes, so navigating away
 * from a broken page recovers without a reload. `variant="inline"` keeps the surrounding shell (sidebar) on screen.
 */
export default class ErrorBoundary extends Component {
  state = { error: null, reference: null }

  static getDerivedStateFromError(error) {
    return { error, reference: error?.requestId || newReference() }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', this.state.reference, error, info?.componentStack)
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.reset()
  }

  reset = () => this.setState({ error: null, reference: null })

  render() {
    const { error, reference } = this.state
    if (!error) return this.props.children
    return <ErrorFallback error={error} reference={reference} variant={this.props.variant} onRetry={this.reset} />
  }
}

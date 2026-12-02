import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ErrorBoundary, { isChunkError } from './ErrorBoundary.jsx'
import { ApiError } from '../lib/api/errors.js'

let explode = true
let toThrow = new Error('secret internal detail: db password is hunter2')
function Boom() {
  if (explode) throw toThrow
  return <p>all good</p>
}

beforeEach(() => {
  explode = true
  toThrow = new Error('secret internal detail: db password is hunter2')
  vi.spyOn(console, 'error').mockImplementation(() => {}) // React and the boundary both log; keep test output clean
})
afterEach(() => vi.restoreAllMocks())

describe('ErrorBoundary', () => {
  it('shows a friendly fallback with a reference and never the raw error text', () => {
    render(<ErrorBoundary variant="inline"><Boom /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong/i)
    expect(screen.getByText(/^Ref: \S+/)).toBeInTheDocument()
    expect(screen.queryByText(/hunter2/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /reload/i })).toBeInTheDocument()
  })

  it('uses the API request id as the reference when the error carries one', () => {
    toThrow = new ApiError({ status: 500, code: 'server_error', requestId: 'req-abc-123' })
    render(<ErrorBoundary variant="inline"><Boom /></ErrorBoundary>)
    expect(screen.getByText('Ref: req-abc-123')).toBeInTheDocument()
  })

  it('"Try again" re-renders the children', async () => {
    render(<ErrorBoundary variant="inline"><Boom /></ErrorBoundary>)
    explode = false
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(screen.getByText('all good')).toBeInTheDocument()
  })

  it('recovers by itself when resetKey changes (navigating away from a broken page)', () => {
    const { rerender } = render(<ErrorBoundary variant="inline" resetKey="/a"><Boom /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    explode = false
    rerender(<ErrorBoundary variant="inline" resetKey="/b"><Boom /></ErrorBoundary>)
    expect(screen.getByText('all good')).toBeInTheDocument()
  })

  it('a lazy-chunk failure says a new version is available and offers only Reload', () => {
    toThrow = new Error('Failed to fetch dynamically imported module: https://app.example/assets/Dashboard-abc.js')
    expect(isChunkError(toThrow)).toBe(true)
    render(<ErrorBoundary variant="inline"><Boom /></ErrorBoundary>)
    expect(screen.getByRole('heading', { name: /new version is available/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /reload/i })).toBeInTheDocument()
  })

  it('page variant also offers a way home', () => {
    render(<ErrorBoundary variant="page"><Boom /></ErrorBoundary>)
    expect(screen.getByRole('link', { name: /go to home/i })).toHaveAttribute('href', '/')
  })

  it('renders children untouched when nothing throws', () => {
    explode = false
    render(<ErrorBoundary><Boom /></ErrorBoundary>)
    expect(screen.getByText('all good')).toBeInTheDocument()
  })
})

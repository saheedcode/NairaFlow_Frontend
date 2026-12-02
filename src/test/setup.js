import '@testing-library/jest-dom/vitest'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { server } from './server.js'

function canPassSignalToFetch(signal) {
  try {
    new Request('http://localhost', { signal })
    return true
  } catch {
    return false
  }
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  const interceptedFetch = globalThis.fetch
  globalThis.fetch = (input, init = {}) => {
    if (init.signal && !canPassSignalToFetch(init.signal)) {
      const compatibleInit = { ...init }
      delete compatibleInit.signal
      return interceptedFetch(input, compatibleInit)
    }
    return interceptedFetch(input, init)
  }
})
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

// DOM-only setup. Files that opt into `// @vitest-environment node` (API client tests) skip this.
if (typeof window !== 'undefined') {
  const { cleanup } = await import('@testing-library/react')
  afterEach(() => cleanup())
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  window.matchMedia =
    window.matchMedia ||
    ((query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }))
}

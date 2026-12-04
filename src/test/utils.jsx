import { render } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { createQueryClient } from '../lib/queryClient.js'
import { ToastProvider } from '../components/ui/Toast.jsx'
import { AuthProvider } from '../context/AuthContext.jsx'
import { MockFinanceProvider } from '../context/MockFinanceContext.jsx'
import { clearSession, getApiBase } from '../lib/api/client.js'
import { tokenStore } from '../lib/api/tokenStore.js'
import App from '../App.jsx'
import { server } from './server.js'

export const API = getApiBase()

export const makeUser = (over = {}) => ({
  id: 1,
  email: 'ada@example.com',
  full_name: 'Ada Obi',
  role: 'customer',
  ...over,
})

export function LocationProbe() {
  const l = useLocation()
  return <output data-testid="location">{l.pathname + l.search}</output>
}

export const resetAuthState = () => clearSession()

/**
 * Signed-in session. Tokens live in memory only, so a fresh page load has none: this seeds a refresh token (as if the user
 * had just signed in) and the app's bootstrap exchanges it for the rotated pair. /auth/me/ returns `user`.
 */
export function mockSession(user = makeUser()) {
  tokenStore.set({ access: 'seed-access', refresh: 'seed-refresh' })
  server.use(
    http.post(`${API}/auth/refresh/`, () => HttpResponse.json({ access: 'access-token', refresh: 'refresh-token-2' })),
    http.get(`${API}/auth/me/`, () => HttpResponse.json(user)),
    http.post(`${API}/auth/logout/`, () => HttpResponse.json({}))
  )
}

/** No session: nothing in memory (a fresh load). The app never calls refresh without a refresh token; the handler is a safety net. */
export function mockAnonymous() {
  tokenStore.clear()
  server.use(http.post(`${API}/auth/refresh/`, () => HttpResponse.json({ detail: 'Token is invalid or expired' }, { status: 401 })))
}

export function renderApp(route = '/', { queryClient = createQueryClient() } = {}) {
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={[route]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <AuthProvider>
            <MockFinanceProvider>
              <App />
              <LocationProbe />
            </MockFinanceProvider>
          </AuthProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
  return { ...utils, queryClient }
}

export const envelope = (code, message, extra = {}) => ({ error: { code, message, ...extra } })

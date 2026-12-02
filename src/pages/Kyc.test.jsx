import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'

beforeEach(() => {
  resetAuthState()
})

describe('verification status', () => {
  it('renders backend verification status and prevents unsupported submissions', async () => {
    mockSession(makeUser())
    const writeCalls = []
    server.use(
      http.get(`${API}/kyc/status/`, () => HttpResponse.json({
        tier: 2,
        tier_name: 'Tier 2',
        status: 'approved',
        verification: 'verified',
        limits: { daily_limit: { kobo: 5_000_000, naira: '50000.00' } },
      })),
      http.post(`${API}/kyc/selfie/`, () => { writeCalls.push('selfie'); return HttpResponse.json({}) }),
      http.post(`${API}/kyc/identity/`, () => { writeCalls.push('identity'); return HttpResponse.json({}) }),
      http.post(`${API}/kyc/documents/`, () => { writeCalls.push('documents'); return HttpResponse.json({}) })
    )
    renderApp('/dashboard/kyc')

    expect(await screen.findByRole('heading', { level: 1, name: 'Verification status' }, { timeout: 5000 })).toBeInTheDocument()
    expect(await screen.findByText('Tier 2')).toBeInTheDocument()
    expect(screen.getByText('approved')).toBeInTheDocument()
    expect(screen.getByText('verified')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upgrade verification' })).toBeDisabled()
    expect(screen.getByText(/verification submissions are not available yet/i)).toBeInTheDocument()
    expect(writeCalls).toEqual([])
  })
})

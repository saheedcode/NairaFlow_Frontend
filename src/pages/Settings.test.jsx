import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'

beforeEach(() => {
  resetAuthState()
  localStorage.clear()
})

describe('settings', () => {
  it('offers only the device-local balance preference and supported navigation actions', async () => {
    mockSession(makeUser())
    const unsupportedCalls = []
    server.use(
      http.get(`${API}/auth/preferences/`, () => { unsupportedCalls.push('preferences'); return HttpResponse.json({}) }),
      http.get(`${API}/auth/sessions/`, () => { unsupportedCalls.push('sessions'); return HttpResponse.json({}) }),
      http.get(`${API}/auth/pin/`, () => { unsupportedCalls.push('pin'); return HttpResponse.json({}) }),
      http.post(`${API}/auth/change-password/`, () => { unsupportedCalls.push('password'); return HttpResponse.json({}) })
    )
    renderApp('/dashboard/settings')

    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    const toggle = screen.getByRole('switch', { name: 'Hide wallet balance on this device' })
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(localStorage.getItem('nf.dashboard.balanceHidden')).toBe('1')
    expect(screen.getByRole('link', { name: 'Reset password' })).toHaveAttribute('href', '/forgot-password')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(unsupportedCalls).toEqual([])
  })
})

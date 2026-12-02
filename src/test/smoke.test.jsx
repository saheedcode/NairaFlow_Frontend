import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { mockAnonymous, renderApp, resetAuthState } from './utils.jsx'

describe('foundation smoke', () => {
  it('renders the home page (routes are lazy, so wait for the chunk)', async () => {
    resetAuthState()
    mockAnonymous()
    renderApp('/')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/Bank Smarter/i)
  })

  it('has MSW wired', async () => {
    const res = await fetch('http://localhost:5173/api/v1/__test__/ping')
    expect(await res.json()).toEqual({ ok: true })
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import { makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'

beforeEach(() => resetAuthState())

describe('Admin home', () => {
  it('links to the live screens and shows later-part screens disabled', async () => {
    mockSession(makeUser({ role: 'admin' }))
    renderApp('/admin')
    await screen.findByRole('heading', { level: 1, name: 'Admin' })
    const main = within(screen.getByRole('main'))
    expect(main.getByRole('link', { name: /Platform earnings/ })).toHaveAttribute('href', '/admin/earnings')
    for (const key of ['admin-withdrawals', 'admin-commissions', 'admin-commission-settings', 'admin-audit']) {
      expect(within(main.getByTestId(`admin-card-${key}`)).getByText('Soon')).toBeInTheDocument()
    }
    for (const name of [/Withdrawals/, /Commission history/, /Commission settings/, /Audit logs/]) expect(main.queryByRole('link', { name })).not.toBeInTheDocument()
  })

  it('a not-yet-built admin path shows the placeholder, not a blank page', async () => {
    mockSession(makeUser({ role: 'admin' }))
    renderApp('/admin/withdrawals')
    expect(await screen.findByText(/Coming soon\. This area is built in Part 18 or 19/)).toBeInTheDocument()
  })
})

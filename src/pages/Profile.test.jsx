import { beforeEach, describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, makeUser, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'

beforeEach(() => {
  resetAuthState()
})

describe('profile', () => {
  it('shows the signed-in user and exposes no unsupported profile mutations', async () => {
    mockSession(makeUser({ full_name: 'Ada Obi', email: 'ada@example.com', phone: '+2348012345678' }))
    const mutationCalls = []
    server.use(
      http.patch(`${API}/auth/me/`, async ({ request }) => {
        mutationCalls.push(await request.json())
        return HttpResponse.json({})
      }),
      http.post(`${API}/media/sign/`, () => HttpResponse.json({}))
    )
    renderApp('/dashboard/profile')

    const heading = await screen.findByRole('heading', { level: 1, name: 'Profile' }, { timeout: 5000 })
    const main = within(heading.closest('main'))
    expect(main.getByText('Ada Obi')).toBeInTheDocument()
    expect(main.getByText('ada@example.com')).toBeInTheDocument()
    expect(main.getByText('+2348012345678')).toBeInTheDocument()
    expect(screen.getByText(/profile editing and avatar uploads are not available yet/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /edit profile|change profile photo/i })).not.toBeInTheDocument()
    expect(mutationCalls).toEqual([])
  })
})

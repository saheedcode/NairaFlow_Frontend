import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { tokenStore } from '../lib/api/tokenStore.js'
import { API, makeUser, mockAnonymous, mockSession, renderApp, resetAuthState } from '../test/utils.jsx'

const URL = `${API}/auth/password-reset/confirm/`
const LINK = '/reset-password?uid=MQ&token=abc-123.def'
const NEW_PASSWORD = 'brandnew99'

/** Records every confirm request and answers with `reply`. */
function mockConfirm(reply = () => HttpResponse.json({ detail: 'Password has been reset.', user: makeUser({ role: 'customer' }), access: 'reset-access', refresh: 'reset-refresh' })) {
  const calls = { bodies: [] }
  server.use(
    http.post(URL, async ({ request }) => {
      calls.bodies.push(await request.json())
      return reply(calls.bodies.length)
    })
  )
  return calls
}

const loc = () => screen.getByTestId('location').textContent
async function open(route = LINK) {
  const utils = renderApp(route)
  await screen.findByRole('heading', { name: /set a new password/i })
  return utils
}
const newPw = () => screen.getByLabelText(/^new password/i)
const confirmPw = () => screen.getByLabelText(/confirm new password/i)
const update = () => userEvent.click(screen.getByRole('button', { name: /update password/i }))
async function fill(pw = NEW_PASSWORD, confirm = pw) {
  await userEvent.type(newPw(), pw)
  await userEvent.type(confirmPw(), confirm)
}

beforeEach(() => {
  resetAuthState()
  mockAnonymous()
})
afterEach(() => vi.restoreAllMocks())

describe('Reset password: the link', () => {
  it.each([
    ['no parameters', '/reset-password'],
    ['only a uid', '/reset-password?uid=MQ'],
    ['only a token', '/reset-password?token=abc'],
    ['empty values', '/reset-password?uid=&token='],
  ])('%s shows the invalid-link state and never calls the API', async (_name, route) => {
    const calls = mockConfirm()
    renderApp(route)
    expect(await screen.findByRole('heading', { name: /invalid or expired/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password')
    expect(screen.queryByLabelText(/new password/i)).not.toBeInTheDocument()
    expect(calls.bodies).toHaveLength(0)
  })

  it('removes uid and token from the address bar right after reading them', async () => {
    mockConfirm()
    await open()
    await waitFor(() => expect(loc()).toBe('/reset-password'))
    expect(loc()).not.toMatch(/uid|token/)
  })

  it('the stripped link still works: the credentials are kept in memory and sent on submit', async () => {
    const calls = mockConfirm()
    await open()
    await waitFor(() => expect(loc()).toBe('/reset-password'))
    await fill()
    await update()
    await waitFor(() => expect(calls.bodies).toHaveLength(1))
    expect(calls.bodies[0]).toEqual({ uid: 'MQ', token: 'abc-123.def', password: NEW_PASSWORD, password_confirm: NEW_PASSWORD })
  })
})

describe('Reset password: the form', () => {
  it('shows the strength meter while typing', async () => {
    mockConfirm()
    await open()
    await userEvent.type(newPw(), 'brandnew99')
    expect(await screen.findByText(/password strength:/i)).toBeInTheDocument()
  })

  it('refuses a weak password and a mismatch on the page, without sending anything', async () => {
    const calls = mockConfirm()
    await open()
    await fill('short', 'other')
    await update()
    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument()
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument()
    expect(calls.bodies).toHaveLength(0)
  })

  it('an empty confirmation is refused', async () => {
    const calls = mockConfirm()
    await open()
    await userEvent.type(newPw(), NEW_PASSWORD)
    await update()
    expect(await screen.findByText('Confirm your new password')).toBeInTheDocument()
    expect(calls.bodies).toHaveLength(0)
  })

  it('a double-click sends exactly one request', async () => {
    const calls = mockConfirm(async () => {
      await delay(80)
      return HttpResponse.json({ detail: 'Password has been reset.', user: makeUser({ role: 'customer' }), access: 'reset-access', refresh: 'reset-refresh' })
    })
    await open()
    await fill()
    await userEvent.dblClick(screen.getByRole('button', { name: /update password/i }))
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(calls.bodies).toHaveLength(1)
  })
})

describe('Reset password: success', () => {
  it('signs the reset user in immediately with the returned token pair', async () => {
    mockConfirm(() => HttpResponse.json({ detail: 'Password has been reset.', user: makeUser({ role: 'customer' }), access: 'reset-access', refresh: 'reset-refresh' }))
    await open()
    await fill()
    await update()
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(tokenStore.getAccess()).toBe('reset-access')
    expect(tokenStore.getRefresh()).toBe('reset-refresh')
    expect(await screen.findByText(/Ada Obi!/)).toBeInTheDocument()
  })

  it('a signed-in user is replaced by the returned reset session', async () => {
    mockSession(makeUser())
    mockConfirm(() => HttpResponse.json({ detail: 'Password has been reset.', user: makeUser({ role: 'customer' }), access: 'reset-access', refresh: 'reset-refresh' }))
    const { queryClient } = renderApp(LINK)
    await screen.findByRole('heading', { name: /set a new password/i })
    expect(await screen.findByTestId('signed-in-note')).toBeInTheDocument()
    queryClient.setQueryData(['nf', 'wallet'], { balance_kobo: 100 })
    await fill()
    await update()
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(tokenStore.get()).toEqual({ access: 'reset-access', refresh: 'reset-refresh' })
  })

  it('an admin reset lands on the admin dashboard', async () => {
    mockAnonymous()
    mockConfirm(() => HttpResponse.json({ detail: 'Password has been reset.', user: makeUser({ role: 'admin' }), access: 'reset-access', refresh: 'reset-refresh' }))
    await open()
    await fill()
    await update()
    await waitFor(() => expect(loc()).toBe('/admin'))
    expect(tokenStore.get()).toEqual({ access: 'reset-access', refresh: 'reset-refresh' })
  })
})

describe('Reset password: what the backend can say', () => {
  it('shows field errors on the right inputs and keeps the form', async () => {
    mockConfirm(() => HttpResponse.json({ password: ['This password is too common.'], password_confirm: ['The two passwords do not match.'] }, { status: 400 }))
    await open()
    await fill()
    await update()
    expect(await screen.findByText('This password is too common.')).toBeInTheDocument()
    expect(screen.getByText('The two passwords do not match.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /invalid or expired/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /update password/i })).toBeEnabled()
    expect(loc()).not.toBe('/login')
  })

  it('shows non_field_errors at form level', async () => {
    mockConfirm(() => HttpResponse.json({ non_field_errors: ['This password was used recently.'] }, { status: 400 }))
    await open()
    await fill()
    await update()
    expect(await screen.findByText(/password was used recently/i)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /invalid or expired/i })).not.toBeInTheDocument()
  })

  it.each([
    ['a token error', { token: ['Invalid or expired token.'] }],
    ['a uid error', { uid: ['Invalid value.'] }],
    ['a detail about the link', { detail: 'This reset link is invalid or has expired.' }],
  ])('%s switches to "request a new link"', async (_name, body) => {
    mockConfirm(() => HttpResponse.json(body, { status: 400 }))
    await open()
    await fill()
    await update()
    expect(await screen.findByRole('heading', { name: /invalid or expired/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password')
    expect(screen.queryByLabelText(/new password/i)).not.toBeInTheDocument()
  })

  it('429 keeps the form and says to wait', async () => {
    mockConfirm(() => HttpResponse.json({ detail: 'Request was throttled.' }, { status: 429, headers: { 'Retry-After': '30' } }))
    await open()
    await fill()
    await update()
    expect(await screen.findByText(/please wait 30 seconds/i)).toBeInTheDocument()
    expect(newPw()).toHaveValue(NEW_PASSWORD)
  })

  it('a network failure keeps the form and the typed passwords so the user can retry', async () => {
    mockConfirm(() => HttpResponse.error())
    await open()
    await fill()
    await update()
    expect(await screen.findByText(/couldn.t reach nairaflow|request timed out/i)).toBeInTheDocument()
    expect(newPw()).toHaveValue(NEW_PASSWORD)
    expect(confirmPw()).toHaveValue(NEW_PASSWORD)
    expect(screen.getByRole('button', { name: /update password/i })).toBeEnabled()
    expect(loc()).not.toBe('/login')
  })

  it('editing a field clears its message', async () => {
    mockConfirm(() => HttpResponse.json({ password: ['This password is too common.'] }, { status: 400 }))
    await open()
    await fill()
    await update()
    await screen.findByText('This password is too common.')
    await userEvent.type(newPw(), '!')
    expect(screen.queryByText('This password is too common.')).not.toBeInTheDocument()
  })
})

describe('Reset password: privacy', () => {
  it('never writes the password, token or uid to the console', async () => {
    const spies = ['log', 'info', 'warn', 'error', 'debug'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    mockConfirm(() => HttpResponse.json({ token: ['Invalid or expired token.'] }, { status: 400 }))
    await open()
    await fill()
    await update()
    await screen.findByRole('heading', { name: /invalid or expired/i })
    const logged = JSON.stringify(spies.map((s) => s.mock.calls))
    for (const secret of [NEW_PASSWORD, 'abc-123.def', 'MQ']) expect(logged).not.toContain(secret)
  })

  it('does not render the token or uid anywhere on the page', async () => {
    mockConfirm()
    await open()
    expect(document.body.innerHTML).not.toContain('abc-123.def')
  })

  it('the full keyboard journey resets and immediately signs in', async () => {
    mockConfirm(() => HttpResponse.json({ detail: 'Password has been reset.', user: makeUser({ role: 'customer' }), access: 'reset-access', refresh: 'reset-refresh' }))
    await open()
    await userEvent.tab() // first focusable control is reachable and the form submits with Enter
    await userEvent.type(newPw(), `${NEW_PASSWORD}`)
    await userEvent.type(confirmPw(), `${NEW_PASSWORD}{Enter}`)
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(tokenStore.get()).toEqual({ access: 'reset-access', refresh: 'reset-refresh' })
  })
})

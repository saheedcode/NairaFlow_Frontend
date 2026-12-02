import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, mockAnonymous, renderApp, resetAuthState } from '../test/utils.jsx'

const URL = `${API}/auth/password-reset/`
const CONFIRMATION = /if an account exists for that email, we've sent a reset link/i

/** Records every request to auth/password-reset/ and answers with `reply` (a function returning a Response). */
function mockReset(reply = () => HttpResponse.json({ detail: 'If an account exists, a reset link has been sent.' }, { status: 202 })) {
  const calls = { bodies: [], auth: [] }
  server.use(
    http.post(URL, async ({ request }) => {
      calls.bodies.push(await request.json())
      calls.auth.push(request.headers.get('authorization'))
      return reply(calls.bodies.length)
    })
  )
  return calls
}

async function open() {
  renderApp('/forgot-password')
  await screen.findByRole('heading', { name: /forgot your password/i })
}
const send = () => userEvent.click(screen.getByRole('button', { name: /send reset link/i }))
async function sendFor(email = 'ada@example.com') {
  await userEvent.type(screen.getByLabelText(/email address/i), email)
  await send()
}

beforeEach(() => {
  resetAuthState()
  mockAnonymous()
})
afterEach(() => vi.restoreAllMocks())

describe('Forgot password: validation', () => {
  it('an empty email is refused on the page and nothing is sent', async () => {
    const calls = mockReset()
    await open()
    await send()
    expect(await screen.findByText('Enter the email address you signed up with')).toBeInTheDocument()
    expect(calls.bodies).toHaveLength(0)
  })

  it('a malformed email is refused on the page and nothing is sent', async () => {
    const calls = mockReset()
    await open()
    await sendFor('not-an-email')
    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument()
    expect(calls.bodies).toHaveLength(0)
  })

  it('the message clears as the user edits the email', async () => {
    mockReset()
    await open()
    await send()
    await screen.findByText('Enter the email address you signed up with')
    await userEvent.type(screen.getByLabelText(/email address/i), 'a')
    expect(screen.queryByText('Enter the email address you signed up with')).not.toBeInTheDocument()
  })
})

describe('Forgot password: the same confirmation whatever the account', () => {
  it('202: sends { email } trimmed and lower-cased, with no Authorization header, then confirms', async () => {
    const calls = mockReset()
    await open()
    await sendFor('  Ada@Example.com ')
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
    expect(screen.getByText(CONFIRMATION)).toBeInTheDocument()
    expect(calls.bodies).toEqual([{ email: 'ada@example.com' }])
    expect(calls.auth).toEqual([null])
  })

  it.each([
    ['a 404 (unknown account)', () => HttpResponse.json({ detail: 'Not found.' }, { status: 404 })],
    ['a 400 about the email', () => HttpResponse.json({ email: ['No account found with that email.'] }, { status: 400 })],
  ])('%s shows exactly the same confirmation and never reveals the account', async (_name, reply) => {
    mockReset(reply)
    await open()
    await sendFor('nobody@example.com')
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
    expect(screen.getByText(CONFIRMATION)).toBeInTheDocument()
    expect(screen.queryByText(/no account|not found|doesn.t exist|does not exist|server error/i)).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeEmptyDOMElement() // no error is shown
  })

  it('the confirmation links back to sign in', async () => {
    mockReset()
    await open()
    await sendFor()
    expect(await screen.findByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login')
  })
})

describe('Forgot password: the only errors shown', () => {
  it('429 with Retry-After: says so, starts that countdown, stays on the form and blocks another send', async () => {
    const calls = mockReset(() => HttpResponse.json({ detail: 'Too many requests.' }, { status: 429, headers: { 'Retry-After': '45' } }))
    await open()
    await sendFor()
    expect(await screen.findByText(/too many reset requests/i)).toBeInTheDocument()
    const wait = await screen.findByRole('button', { name: /try again in 4\ds/i })
    expect(wait).toBeDisabled()
    expect(screen.getByRole('heading', { name: /forgot your password/i })).toBeInTheDocument() // no confirmation
    expect(screen.queryByText(CONFIRMATION)).not.toBeInTheDocument()
    await userEvent.click(wait)
    expect(calls.bodies).toHaveLength(1)
  })

  it('429 without a header uses the seconds in the throttle message', async () => {
    mockReset(() => HttpResponse.json({ detail: 'Request was throttled. Expected available in 42 seconds.' }, { status: 429 }))
    await open()
    await sendFor()
    expect(await screen.findByRole('button', { name: /try again in (41|42)s/i })).toBeDisabled()
  })

  it('429 lets the user try again once the countdown ends', async () => {
    let n = 0
    mockReset(() => (++n === 1 ? HttpResponse.json({ detail: 'Slow down.' }, { status: 429, headers: { 'Retry-After': '1' } }) : HttpResponse.json({}, { status: 202 })))
    await open()
    await sendFor()
    await screen.findByRole('button', { name: /try again in \ds/i })
    const again = await screen.findByRole('button', { name: 'Send reset link' }, { timeout: 4000 })
    expect(again).toBeEnabled()
    await userEvent.click(again)
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
  })

  it('a 500 stays on the form and shows a temporary outage message', async () => {
    mockReset(() => HttpResponse.json({ detail: 'Server error.' }, { status: 500 }))
    await open()
    await sendFor('nobody@example.com')
    expect(await screen.findByText(/temporarily unavailable/i)).toBeInTheDocument()
    expect(screen.queryByText(CONFIRMATION)).not.toBeInTheDocument()
  })

  it('a network failure says so, keeps the form usable (no cooldown) and a retry works', async () => {
    let up = false
    const calls = mockReset(() => (up ? HttpResponse.json({}, { status: 202 }) : HttpResponse.error()))
    await open()
    await sendFor()
    expect(await screen.findByText(/couldn.t reach nairaflow|request timed out/i)).toBeInTheDocument()
    expect(screen.queryByText(CONFIRMATION)).not.toBeInTheDocument()
    const retry = screen.getByRole('button', { name: 'Send reset link' })
    expect(retry).toBeEnabled()
    up = true
    await userEvent.click(retry)
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
    expect(calls.bodies).toHaveLength(2)
  })
})

describe('Forgot password: resend cooldown', () => {
  it('after a request the resend button counts down from 60 and cannot send again', async () => {
    const calls = mockReset()
    await open()
    await sendFor()
    const resend = await screen.findByRole('button', { name: /send again in (59|60)s/i })
    expect(resend).toBeDisabled()
    await userEvent.click(resend)
    expect(calls.bodies).toHaveLength(1)
  })

  it('a double-click sends exactly one request', async () => {
    const calls = mockReset(async () => {
      await delay(80)
      return HttpResponse.json({}, { status: 202 })
    })
    await open()
    await userEvent.type(screen.getByLabelText(/email address/i), 'ada@example.com')
    await userEvent.dblClick(screen.getByRole('button', { name: /send reset link/i }))
    await screen.findByRole('heading', { name: 'Check your email' })
    expect(calls.bodies).toHaveLength(1)
  })
})

describe('Forgot password: privacy and entry points', () => {
  it('never writes the email to the console', async () => {
    const spies = ['log', 'info', 'warn', 'error', 'debug'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    mockReset(() => HttpResponse.json({ detail: 'Not found.' }, { status: 404 }))
    await open()
    await sendFor('secret.person@example.com')
    await screen.findByRole('heading', { name: 'Check your email' })
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain('secret.person')
  })

  it('the Login page links to /forgot-password', async () => {
    renderApp('/login')
    await userEvent.click(await screen.findByRole('link', { name: /forgot password/i }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/forgot-password'))
    expect(await screen.findByRole('heading', { name: /forgot your password/i })).toBeInTheDocument()
  })
})

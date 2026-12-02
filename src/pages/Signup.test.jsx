import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { API, makeUser, mockAnonymous, renderApp, resetAuthState } from '../test/utils.jsx'
import { tokenStore } from '../lib/api/index.js'
import { toApiPhone } from '../lib/phone.js'

beforeEach(resetAuthState)
const loc = () => screen.getByTestId('location').textContent

async function openSignup() {
  mockAnonymous()
  renderApp('/signup')
  await screen.findByRole('heading', { name: 'Create Account' })
}
async function fillValid(overrides = {}) {
  const v = { name: 'Ada Obi', email: 'Ada@Example.com', phone: '0803 123 4567', password: 'goodpass1', confirm: 'goodpass1', ...overrides }
  await userEvent.type(screen.getByPlaceholderText(/enter your full name/i), v.name)
  await userEvent.type(screen.getByPlaceholderText(/enter your email/i), v.email)
  await userEvent.type(screen.getByPlaceholderText(/enter your phone/i), v.phone)
  await userEvent.type(screen.getByPlaceholderText(/create a strong password/i), v.password)
  await userEvent.type(screen.getByPlaceholderText(/confirm your password/i), v.confirm)
  await userEvent.click(screen.getByRole('checkbox'))
}
const submit = () => userEvent.click(screen.getByRole('button', { name: /^create account$/i }))
const registerOk = (onBody, user = makeUser()) =>
  http.post(`${API}/auth/register/`, async ({ request }) => {
    onBody?.(await request.json())
    return HttpResponse.json({ user, access: 'reg-access', refresh: 'reg-refresh' }, { status: 201 })
  })

describe('toApiPhone', () => {
  it.each([
    ['0803 123 4567', '2348031234567'],
    ['+234 803 123 4567', '2348031234567'],
    ['2348031234567', '2348031234567'],
    ['803-123-4567', '2348031234567'],
    ['(0803) 123.4567', '2348031234567'],
  ])('%s -> %s', (input, out) => expect(toApiPhone(input)).toBe(out))

  it.each(['', '12345', '0603 123 4567', 'abc', '+44 7700 900123'])('rejects %j', (input) => expect(toApiPhone(input)).toBeNull())
})

describe('Signup', () => {
  it('has no account-type selector and no verification wording', async () => {
    await openSignup()
    expect(screen.queryByRole('button', { name: /business account|personal account/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/verify|check your email/i)).not.toBeInTheDocument()
  })

  it('shows validation errors and makes no request', async () => {
    await openSignup()
    let calls = 0
    server.use(http.post(`${API}/auth/register/`, () => { calls++; return HttpResponse.json({}, { status: 201 }) }))
    await submit()
    expect(await screen.findByText(/enter your full name/i)).toBeInTheDocument()
    expect(screen.getByText(/enter a valid email address/i)).toBeInTheDocument()
    expect(screen.getByText(/valid nigerian phone number/i)).toBeInTheDocument()
    expect(screen.getByText(/enter a password/i)).toBeInTheDocument()
    expect(screen.getByText(/accept the terms/i)).toBeInTheDocument()
    expect(calls).toBe(0)
  })

  it('blocks a password mismatch and a weak password on the client', async () => {
    await openSignup()
    let calls = 0
    server.use(http.post(`${API}/auth/register/`, () => { calls++; return HttpResponse.json({}, { status: 201 }) }))
    await fillValid({ password: 'short', confirm: 'different' })
    await submit()
    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument()
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument()
    expect(calls).toBe(0)
  })

  it('keeps the strength meter', async () => {
    await openSignup()
    await userEvent.type(screen.getByPlaceholderText(/create a strong password/i), 'abc')
    expect(screen.getByText(/password strength: weak/i)).toBeInTheDocument()
  })

  it('registers, stores BOTH tokens, signs in and lands on the dashboard (no check-email step)', async () => {
    let sent
    await openSignup()
    server.use(registerOk((b) => { sent = b }))
    await fillValid()
    await submit()
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(sent).toEqual({
      email: 'ada@example.com',
      phone: '2348031234567',
      full_name: 'Ada Obi',
      password: 'goodpass1',
      password_confirm: 'goodpass1',
    })
    expect(sent).not.toHaveProperty('account_type')
    expect(tokenStore.get()).toEqual({ access: 'reg-access', refresh: 'reg-refresh' })
  })

  it.each([
    ['+234 803 123 4567', '2348031234567'],
    ['8031234567', '2348031234567'],
  ])('sends phone %s as %s', async (typed, expected) => {
    let sent
    await openSignup()
    server.use(registerOk((b) => { sent = b }))
    await fillValid({ phone: typed })
    await submit()
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(sent.phone).toBe(expected)
  })

  it('falls back to GET auth/me/ when the response has no user', async () => {
    await openSignup()
    server.use(
      http.post(`${API}/auth/register/`, () => HttpResponse.json({ access: 'a', refresh: 'r' }, { status: 201 })),
      http.get(`${API}/auth/me/`, () => HttpResponse.json(makeUser()))
    )
    await fillValid()
    await submit()
    await waitFor(() => expect(loc()).toBe('/dashboard'))
  })

  it('maps backend field errors (email taken, weak password, mismatch, invalid phone) onto the fields', async () => {
    await openSignup()
    server.use(
      http.post(`${API}/auth/register/`, () =>
        HttpResponse.json(
          {
            email: ['user with this email already exists.'],
            phone: ['Enter a valid phone number.'],
            password: ['This password is too common.'],
            password_confirm: ['The two password fields did not match.'],
          },
          { status: 400 }
        )
      )
    )
    await fillValid()
    await submit()
    expect(await screen.findByText('user with this email already exists.')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid phone number.')).toBeInTheDocument()
    expect(screen.getByText('This password is too common.')).toBeInTheDocument()
    expect(screen.getByText('The two password fields did not match.')).toBeInTheDocument()
    expect(loc()).toBe('/signup')
    expect(tokenStore.get()).toEqual({ access: null, refresh: null })
  })

  it('submits once on a double click', async () => {
    let calls = 0
    await openSignup()
    server.use(
      http.post(`${API}/auth/register/`, async () => {
        calls++
        await new Promise((r) => setTimeout(r, 50))
        return HttpResponse.json({ user: makeUser(), access: 'a', refresh: 'r' }, { status: 201 })
      })
    )
    await fillValid()
    const btn = screen.getByRole('button', { name: /^create account$/i })
    await userEvent.dblClick(btn)
    await waitFor(() => expect(loc()).toBe('/dashboard'))
    expect(calls).toBe(1)
  })

  it('does not render the Google button when no client id is configured', async () => {
    await openSignup()
    expect(screen.queryByTestId('google-button')).not.toBeInTheDocument()
  })
})

import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from '../test/server.js'
import { configureClient } from '../lib/api/index.js'
import Footer from './Footer.jsx'

const setup = () => {
  configureClient({ baseUrl: 'http://localhost:5173/api/v1' })
  render(<MemoryRouter><Footer /></MemoryRouter>)
}

describe('Footer service status', () => {
  it('makes no request until clicked, then reports all systems operational', async () => {
    let calls = 0
    server.use(
      http.get('http://localhost:5173/healthz/', () => { calls++; return HttpResponse.json({}) }),
      http.get('http://localhost:5173/readyz/', () => { calls++; return HttpResponse.json({}) }),
    )
    setup()
    expect(calls).toBe(0)
    await userEvent.click(screen.getByRole('button', { name: /service status/i }))
    expect(await screen.findByText(/all systems operational/i)).toBeInTheDocument()
    expect(calls).toBe(2)
  })

  it('shows degraded when live but not ready, and a calm message when unreachable', async () => {
    server.use(http.get('http://localhost:5173/readyz/', () => new HttpResponse(null, { status: 503 })))
    setup()
    await userEvent.click(screen.getByRole('button', { name: /service status/i }))
    expect(await screen.findByText(/not fully ready/i)).toBeInTheDocument()

    server.use(http.get('http://localhost:5173/healthz/', () => HttpResponse.error()))
    await userEvent.click(screen.getByRole('button', { name: /service status/i }))
    expect(await screen.findByText(/couldn't reach the service/i)).toBeInTheDocument()
  })
})

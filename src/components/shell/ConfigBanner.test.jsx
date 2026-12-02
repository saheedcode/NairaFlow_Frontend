import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { ConfigGate } from './ConfigBanner.jsx'

const renderGate = (broken) =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/" element={<p>Marketing home</p>} />
        <Route element={<ConfigGate broken={broken} />}>
          <Route path="/login" element={<p>Login page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  )

describe('ConfigGate', () => {
  it('renders the page when the configuration is valid', () => {
    renderGate(false)
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it('shows a visible full-page configuration banner instead of API-dependent routes', () => {
    renderGate(true)
    expect(screen.getByRole('alert')).toHaveTextContent(/not configured correctly/i)
    expect(screen.queryByText('Login page')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /home page/i })).toHaveAttribute('href', '/')
  })
})

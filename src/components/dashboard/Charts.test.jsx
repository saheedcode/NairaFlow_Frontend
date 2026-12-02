import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { OverviewChart } from './Charts.jsx'

const data = Array.from({ length: 5 }, (_, i) => ({ key: `d${i}`, label: `Nov ${i + 1}`, tick: i % 2 === 0, income: i === 4 ? 24575000 : 0, spent: i === 3 ? 150050 : 0 }))

describe('OverviewChart', () => {
  it('exposes the same numbers as a table, formatted from kobo', () => {
    render(<OverviewChart data={data} />)
    const table = screen.getByRole('table', { name: /income and spending/i })
    expect(table).toHaveTextContent('₦245,750.00')
    expect(table).toHaveTextContent('₦1,500.50')
  })

  it('scales the y-axis to the data (compact kobo labels), not a fixed 300k', () => {
    const { container } = render(<OverviewChart data={data} />)
    const labels = [...container.querySelectorAll('svg text')].map((t) => t.textContent)
    expect(labels).toContain('0')
    expect(labels.some((l) => /^₦\d/.test(l))).toBe(true)
    expect(labels).not.toContain('300k')
  })

  it('shows the latest day in the tooltip by default', () => {
    render(<OverviewChart data={data} />)
    expect(screen.getAllByText('Nov 5').length).toBeGreaterThan(0)
  })
})

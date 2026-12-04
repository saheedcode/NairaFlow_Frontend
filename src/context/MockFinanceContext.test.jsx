import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MockFinanceProvider, useMockFinance } from './MockFinanceContext.jsx'

function FinanceProbe() {
  const { state, debitTransaction, createTransaction } = useMockFinance()
  const [results, setResults] = useState(null)

  function runMockTransactions() {
    const input = {
      type: 'airtime',
      amount: 5000,
      fee: 0,
      totalDebit: 5000,
      recipient: '08012345678',
      description: 'Test airtime',
      idempotencyKey: 'mock-test-debit-once',
    }
    const first = debitTransaction(input)
    const replay = debitTransaction(input)
    createTransaction({
      type: 'bill',
      amount: 10000,
      fee: 0,
      totalDebit: 10000,
      status: 'failed',
      description: 'Failed mock bill',
      idempotencyKey: 'mock-test-failed-no-debit',
    })
    setResults({ first: first.reference, replay: replay.reference })
  }

  return (
    <div>
      <output data-testid="wallet-balance">{state.balanceKobo}</output>
      <output data-testid="transaction-count">{state.transactions.length}</output>
      <output data-testid="notification-count">{state.notifications.length}</output>
      <button type="button" onClick={runMockTransactions}>Run mock transactions</button>
      {results && <output data-testid="references">{`${results.first}:${results.replay}`}</output>}
    </div>
  )
}

describe('MockFinanceProvider', () => {
  it('updates successful transactions once and leaves failed transactions undebited', () => {
    render(<MockFinanceProvider><FinanceProbe /></MockFinanceProvider>)
    const startingBalance = Number(screen.getByTestId('wallet-balance').textContent)
    const startingTransactions = Number(screen.getByTestId('transaction-count').textContent)
    const startingNotifications = Number(screen.getByTestId('notification-count').textContent)

    fireEvent.click(screen.getByRole('button', { name: 'Run mock transactions' }))

    expect(screen.getByTestId('wallet-balance')).toHaveTextContent(String(startingBalance - 5000))
    expect(screen.getByTestId('transaction-count')).toHaveTextContent(String(startingTransactions + 2))
    expect(screen.getByTestId('notification-count')).toHaveTextContent(String(startingNotifications + 2))
    const [first, replay] = screen.getByTestId('references').textContent.split(':')
    expect(first).toBe(replay)
  })
})

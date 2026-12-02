import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button, ConfirmDialog, CopyButton, ErrorState, Modal, MoneyInput, StatusPill, ToastProvider, useToast } from './index.js'
import { sanitizeMoneyText } from './MoneyInput.jsx'
import { naira } from '../dashboard/ui.jsx'
import { ApiError } from '../../lib/api/errors.js'

describe('naira() takes kobo', () => {
  it('formats kobo and never hides a non-zero kobo part', () => {
    expect(naira(1000000)).toBe('₦10,000')
    expect(naira(1000050)).toBe('₦10,000.50')
    expect(naira(1000000, 2)).toBe('₦10,000.00')
  })
})

describe('StatusPill', () => {
  it.each([
    ['initiated', 'Initiated'],
    ['pending_authorization', 'Awaiting authorization'],
    ['processing', 'Processing'],
    ['successful', 'Successful'],
    ['failed', 'Failed'],
    ['reversed', 'Reversed'],
  ])('shows a text label for %s', (status, label) => {
    render(<StatusPill status={status} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })
  it('keeps the legacy no-prop usage', () => {
    render(<StatusPill />)
    expect(screen.getByText('Successful')).toBeInTheDocument()
  })
})

describe('MoneyInput', () => {
  it('sanitises to digits and one decimal point with max 2 decimals', () => {
    expect(sanitizeMoneyText('₦1,2a3.4.567')).toBe('123.45')
    expect(sanitizeMoneyText('..5')).toBe('.5')
  })

  function Harness({ onParsed }) {
    const [v, setV] = useState('')
    return <MoneyInput label="Amount" value={v} showErrors max={500000} onChange={(t, p) => { setV(t); onParsed?.(p) }} />
  }

  it('reports parsed kobo, formats on blur and shows validation after typing', async () => {
    const user = userEvent.setup()
    const onParsed = vi.fn()
    render(<Harness onParsed={onParsed} />)
    const input = screen.getByLabelText('Amount')
    await user.type(input, '1000.5')
    expect(onParsed).toHaveBeenLastCalledWith({ kobo: 100050, error: null })
    await user.tab()
    expect(input).toHaveValue('1,000.50')
    await user.clear(input)
    await user.type(input, '9999')
    expect(screen.getByRole('alert')).toHaveTextContent(/above the maximum/i)
    expect(input).toHaveAttribute('aria-invalid', 'true')
  })
})

describe('Button', () => {
  it('is disabled and busy while loading', () => {
    render(<Button loading>Pay</Button>)
    expect(screen.getByRole('button')).toBeDisabled()
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true')
  })
})

describe('Modal', () => {
  function Host({ dismissible = true }) {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>open</button>
        <Modal open={open} onClose={() => setOpen(false)} title="Confirm transfer" dismissible={dismissible}>
          <button>first</button>
          <button>last</button>
        </Modal>
      </>
    )
  }

  it('traps focus, closes on Escape and returns focus to the opener', async () => {
    const user = userEvent.setup()
    render(<Host />)
    const opener = screen.getByText('open')
    await user.click(opener)
    const dialog = screen.getByRole('dialog', { name: 'Confirm transfer' })
    expect(dialog).toBeInTheDocument()
    // Tab cycles within the dialog: close -> first -> last -> close
    const close = screen.getByLabelText('Close')
    expect(close).toHaveFocus()
    await user.tab(); await user.tab(); await user.tab()
    expect(close).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(opener).toHaveFocus()
  })

  it('cannot be dismissed when dismissible is false', async () => {
    const user = userEvent.setup()
    render(<Host dismissible={false} />)
    await user.click(screen.getByText('open'))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('ConfirmDialog', () => {
  it('calls onConfirm and blocks dismissal while loading', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const { rerender } = render(<ConfirmDialog open title="Send ₦100?" onConfirm={onConfirm} onCancel={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    rerender(<ConfirmDialog open loading title="Send ₦100?" onConfirm={onConfirm} onCancel={() => {}} />)
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(screen.queryByLabelText('Close')).toBeNull()
  })
})

describe('ErrorState', () => {
  it('shows a friendly message, request id and Retry', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    const err = new ApiError({ status: 403, code: 'forbidden', requestId: 'req-77' })
    render(<ErrorState error={err} onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent("You don't have permission")
    expect(screen.getByText('Ref: req-77')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalled()
  })
})

describe('Toast', () => {
  function Fire() {
    const toast = useToast()
    return (
      <>
        <button onClick={() => toast.success('₦5,000.00 received')}>ok</button>
        <button onClick={() => toast.error('Transfer failed')}>bad</button>
      </>
    )
  }
  it('announces through polite and assertive live regions', async () => {
    const user = userEvent.setup()
    render(<ToastProvider><Fire /></ToastProvider>)
    await user.click(screen.getByText('ok'))
    await user.click(screen.getByText('bad'))
    expect(screen.getByRole('status')).toHaveTextContent('₦5,000.00 received')
    expect(screen.getByRole('alert')).toHaveTextContent('Transfer failed')
  })
})

describe('CopyButton', () => {
  it('copies and confirms, reporting the result', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const onResult = vi.fn()
    render(<CopyButton value="0123456789" onResult={onResult} />)
    await user.click(screen.getByRole('button', { name: /Copy 0123456789/ }))
    await waitFor(() => expect(screen.getByText('Copied')).toBeInTheDocument())
    expect(writeText).toHaveBeenCalledWith('0123456789')
    expect(onResult).toHaveBeenCalledWith(true)
  })
})

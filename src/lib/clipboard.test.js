import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyToClipboard } from './clipboard.js'

afterEach(() => vi.restoreAllMocks())

describe('copyToClipboard', () => {
  it('uses the Clipboard API when available', async () => {
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    expect(await copyToClipboard('0123456789')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('0123456789')
  })

  it('falls back to execCommand when the Clipboard API is missing or rejects', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
    document.execCommand = vi.fn().mockReturnValue(true)
    expect(await copyToClipboard('abc')).toBe(true)
    expect(document.execCommand).toHaveBeenCalledWith('copy')
    expect(document.querySelector('textarea')).toBeNull() // cleaned up
  })

  it('returns false when everything fails', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    document.execCommand = vi.fn().mockReturnValue(false)
    expect(await copyToClipboard('abc')).toBe(false)
  })
})

import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { FEATURES, FEATURE_INFO, isFeatureOn } from './features.js'
import FeatureGate from '../components/FeatureGate.jsx'

// The real page needs the whole shell (auth, router, query client); the gate's job is only to swap to it.
vi.mock('../pages/ComingSoon.jsx', () => ({
  default: ({ feature }) => <div data-testid="coming-soon">{feature}</div>,
}))

const ON = ['auth', 'dashboard', 'wallet', 'transactions', 'statement', 'kycStatus', 'bankWithdrawals', 'adminEarnings', 'complianceReview', 'walletTransfer', 'funding', 'bills', 'airtime']

describe('FEATURES registry', () => {
  it('has exactly the supported features ON', () => {
    expect(Object.keys(FEATURES).filter((k) => FEATURES[k])).toEqual(ON)
  })

  it('every OFF feature has a title and a one-sentence reason', () => {
    for (const k of Object.keys(FEATURES).filter((k) => !FEATURES[k])) {
      expect(FEATURE_INFO[k], k).toBeTruthy()
      expect(FEATURE_INFO[k].title).toBeTruthy()
      expect(FEATURE_INFO[k].reason).toMatch(/\.$/)
    }
  })

  it('unknown keys fail closed and the registry is frozen', () => {
    expect(isFeatureOn('doesNotExist')).toBe(false)
    expect(Object.isFrozen(FEATURES)).toBe(true)
  })
})

describe('<FeatureGate>', () => {
  it('renders children when the feature is ON', () => {
    render(<FeatureGate feature="wallet"><p>real page</p></FeatureGate>)
    expect(screen.getByText('real page')).toBeInTheDocument()
  })

  it('renders ComingSoon and never mounts children when OFF', async () => {
    let mounted = false
    const Child = () => {
      mounted = true
      return <p>secret page</p>
    }
    render(<FeatureGate feature="notifications"><Child /></FeatureGate>)
    expect(await screen.findByTestId('coming-soon')).toHaveTextContent('notifications')
    expect(mounted).toBe(false)
    expect(screen.queryByText('secret page')).not.toBeInTheDocument()
  })

  it('an unknown feature shows ComingSoon', async () => {
    render(<FeatureGate feature="typo"><p>nope</p></FeatureGate>)
    expect(await screen.findByTestId('coming-soon')).toBeInTheDocument()
  })
})

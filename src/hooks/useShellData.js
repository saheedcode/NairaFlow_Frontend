import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext.jsx'
import { kycQuery } from '../lib/queries.js'
import { WALLET_ROLES } from '../routes/nav.js'

/** KYC tier for the chip. Shares the cache with the Dashboard/KYC screens. */
export function useKycTier() {
  const { role, status } = useAuth()
  const enabled = status === 'authenticated' && WALLET_ROLES.includes(role)
  const q = useQuery({ ...kycQuery(), enabled, staleTime: 60_000 })
  const raw = q.data?.tier
  const n = Number(raw)
  return { tier: raw !== null && raw !== undefined && Number.isFinite(n) ? n : null, isLoading: q.isLoading }
}

// Shared query option presets. Wallet and notifications refetch on window focus (per the data-layer spec).
import { keys } from './queryKeys.js'
import { getWallet } from './api/wallet.js'
import { getKycStatus } from './api/kyc.js'
import { listNotifications } from './api/notifications.js'

export const walletQuery = () => ({ queryKey: keys.wallet(), queryFn: ({ signal }) => getWallet({ signal }), staleTime: 10_000, refetchOnWindowFocus: true })
export const kycQuery = () => ({ queryKey: keys.kyc(), queryFn: ({ signal }) => getKycStatus({ signal }) })
export const notificationsQuery = (params = {}) => ({
  queryKey: keys.notifications(params),
  queryFn: ({ signal }) => listNotifications(params, { signal }),
  staleTime: 15_000,
  refetchOnWindowFocus: true,
})

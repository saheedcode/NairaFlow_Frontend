import { QueryClient } from '@tanstack/react-query'
import { keys } from './queryKeys.js'

/** 4xx (except 408/429) are final: do not retry them. Other failures retry twice. */
export function shouldRetry(failureCount, error) {
  const s = error?.status
  if (s >= 400 && s < 500 && s !== 408 && s !== 429) return false
  if (error?.name === 'AbortError') return false
  return failureCount < 2
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000, // no refetch storms: data is fresh for 30s
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        refetchOnWindowFocus: false, // opt in per query (wallet, notifications)
        refetchOnReconnect: true,
      },
      mutations: { retry: false }, // writes are retried only by useIdempotentSubmit
    },
  })
}

/** Refetch everything a money action can change. Call after a terminal transaction status. */
export function invalidateAfterMoneyAction(queryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.wallet() }),
    queryClient.invalidateQueries({ queryKey: ['nf', 'transactions'] }),
    queryClient.invalidateQueries({ queryKey: keys.kyc() }),
    queryClient.invalidateQueries({ queryKey: ['nf', 'notifications'] }),
  ])
}

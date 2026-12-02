import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateAfterMoneyAction } from '../lib/queryClient.js'

export function useInvalidateAfterMoneyAction() {
  const qc = useQueryClient()
  return useCallback(() => invalidateAfterMoneyAction(qc), [qc])
}

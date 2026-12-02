import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { bankHealth, deleteBeneficiary, listBanks, listBeneficiaries, resolveAccount, saveBeneficiary } from '../../lib/api/banks.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { beneficiariesUnsupported, isAccountNumber, normalizeBanks, normalizeBeneficiaries, normalizeHealth, normalizeResolvedAccount } from './adapters.js'

function useEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && WALLET_ROLES.includes(role)
}

/** The bank list changes rarely: cache it for the session. */
export function useBanks() {
  const enabled = useEnabled()
  const q = useQuery({ queryKey: keys.banks(), queryFn: ({ signal }) => listBanks({ signal }), enabled, staleTime: 60 * 60_000, gcTime: 60 * 60_000 })
  const banks = useMemo(() => normalizeBanks(q.data), [q.data])
  return { ...q, banks }
}

/**
 * `banks/resolve/` as soon as a bank is chosen and 10 digits are typed. A failure is shown with a Retry button
 * (never retried automatically: a rate limit must not be hammered). state: idle | resolving | found | error.
 */
export function useResolveAccount(bankCode, accountNumber) {
  const enabled = useEnabled()
  const ready = enabled && Boolean(bankCode) && isAccountNumber(accountNumber)
  const q = useQuery({
    queryKey: keys.bankResolve(bankCode, accountNumber),
    queryFn: ({ signal }) => resolveAccount({ bank_code: bankCode, account_number: accountNumber }, { signal }),
    enabled: ready,
    retry: false,
    staleTime: 5 * 60_000,
    gcTime: 5 * 60_000,
  })
  const account = useMemo(() => (ready && q.data ? normalizeResolvedAccount(q.data, { bankCode, accountNumber }) : null), [ready, q.data, bankCode, accountNumber])
  let state = 'idle'
  if (ready && q.isFetching) state = 'resolving'
  else if (ready && q.isError) state = 'error'
  else if (ready && account) state = 'found'
  else if (ready && q.isSuccess) state = 'error' // answered with no usable name: do not proceed
  return { state, account, error: ready && q.isError ? q.error : null, retry: q.refetch }
}

/** Route health for the chosen bank. A health failure is silent: it must never block a transfer by itself. */
export function useRouteHealth(bankCode) {
  const enabled = useEnabled()
  const q = useQuery({
    queryKey: keys.bankHealth(bankCode),
    queryFn: ({ signal }) => bankHealth({ bank_code: bankCode }, { signal }),
    enabled: enabled && Boolean(bankCode),
    retry: false,
    staleTime: 30_000,
    refetchInterval: 60_000,
  })
  return useMemo(() => (q.isError ? { level: 'ok', message: '' } : normalizeHealth(q.data)), [q.data, q.isError])
}

/** Saved accounts. `supported` is false when the backend has no such endpoint (the UI then hides it). */
export function useBeneficiaries() {
  const enabled = useEnabled()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: keys.beneficiaries(), queryFn: ({ signal }) => listBeneficiaries({ signal }), enabled, retry: false, staleTime: 60_000 })
  const items = useMemo(() => normalizeBeneficiaries(q.data), [q.data])
  const supported = !beneficiariesUnsupported(q.error)
  const save = useMutation({ mutationFn: (body) => saveBeneficiary(body), onSuccess: () => qc.invalidateQueries({ queryKey: keys.beneficiaries() }) })
  const remove = useMutation({ mutationFn: (id) => deleteBeneficiary(id), onSuccess: () => qc.invalidateQueries({ queryKey: keys.beneficiaries() }) })
  return { ...q, items, supported, save, remove }
}

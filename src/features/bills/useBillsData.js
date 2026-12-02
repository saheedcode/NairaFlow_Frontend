import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { deleteBillBeneficiary, listBillBeneficiaries, listCategories, listProviders, quoteBill, saveBillBeneficiary, validateCustomer } from '../../lib/api/bills.js'
import { listTransactions } from '../../lib/api/transactions.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { billBeneficiariesUnsupported, buildQuoteBody, buildValidateBody, isQuoteUnsupported, normalizeBillBeneficiaries, normalizeBillQuote, normalizeCategories, normalizeProviders, normalizeValidation, recentBillsFrom } from './adapters.js'

function useEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && WALLET_ROLES.includes(role)
}

/** bills/categories/: only what the backend enables. Rarely changes: cache for 10 minutes. */
export function useBillCategories() {
  const enabled = useEnabled()
  const q = useQuery({ queryKey: keys.billCategories(), queryFn: ({ signal }) => listCategories({ signal }), enabled, staleTime: 10 * 60_000 })
  const categories = useMemo(() => normalizeCategories(q.data), [q.data])
  return { ...q, categories }
}

/** bills/providers/?category=<slug>. Short cache: a provider can go down at any time. */
export function useBillProviders(categorySlug, kind = 'electricity') {
  const enabled = useEnabled() && Boolean(categorySlug)
  const q = useQuery({
    queryKey: keys.billProviders(categorySlug),
    queryFn: ({ signal }) => listProviders({ category: categorySlug }, { signal }),
    enabled,
    staleTime: 60_000,
  })
  const providers = useMemo(() => normalizeProviders(q.data, kind), [q.data, kind])
  return { ...q, providers }
}

/**
 * Saved meter / smartcard / account numbers for one category. `supported` is false when the backend has no such
 * endpoint (404/501), and the UI then hides the panel. Selecting one never skips validation (BillFlow re-validates).
 */
export function useBillBeneficiaries(categorySlug) {
  const enabled = useEnabled() && Boolean(categorySlug)
  const qc = useQueryClient()
  const key = keys.billBeneficiaries(categorySlug)
  const q = useQuery({ queryKey: key, queryFn: ({ signal }) => listBillBeneficiaries({ category: categorySlug }, { signal }), enabled, retry: false, staleTime: 60_000 })
  const items = useMemo(() => normalizeBillBeneficiaries(q.data, categorySlug), [q.data, categorySlug])
  const supported = !billBeneficiariesUnsupported(q.error)
  const save = useMutation({ mutationFn: (body) => saveBillBeneficiary(body), onSuccess: () => qc.invalidateQueries({ queryKey: key }) })
  const remove = useMutation({ mutationFn: (id) => deleteBillBeneficiary(id), onSuccess: () => qc.invalidateQueries({ queryKey: key }) })
  return { ...q, items, supported, save, remove }
}

const RECENT_PARAMS = { limit: 30 }
/** Recent bill payments, derived from real transaction history (no sample data). */
export function useRecentBills() {
  const enabled = useEnabled()
  const q = useQuery({
    queryKey: keys.transactions(RECENT_PARAMS),
    queryFn: ({ signal }) => listTransactions(RECENT_PARAMS, { signal }),
    enabled,
    staleTime: 15_000,
  })
  const recents = useMemo(() => recentBillsFrom(q.data, 5), [q.data])
  return { ...q, recents }
}

/**
 * Customer validation (meter / smartcard lookup). `state`: idle | loading | valid | error.
 * Only the LATEST request may update the state (a slow earlier answer can never overwrite a newer one) and
 * everything is dropped on unmount. `clear()` throws the validated customer away (the user changed a field).
 */
export function useBillValidation() {
  const [s, setS] = useState({ state: 'idle', validation: null, error: null })
  const seq = useRef(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const validate = useCallback(async (params) => {
    const id = ++seq.current
    setS({ state: 'loading', validation: null, error: null })
    try {
      const validation = normalizeValidation(await validateCustomer(buildValidateBody(params)))
      if (!mounted.current || id !== seq.current) return null
      if (!validation) {
        // The backend answered but gave us no customer name: we will not let anyone pay an unidentified meter.
        setS({ state: 'error', validation: null, error: { code: 'validation_error', status: 422, serverMessage: "We couldn't confirm this number with the provider. Check it and try again." } })
        return null
      }
      setS({ state: 'valid', validation, error: null })
      return validation
    } catch (error) {
      if (mounted.current && id === seq.current) setS({ state: 'error', validation: null, error })
      return null
    }
  }, [])

  const clear = useCallback(() => {
    seq.current += 1
    setS({ state: 'idle', validation: null, error: null })
  }, [])

  return { ...s, validate, clear, isLoading: s.state === 'loading' }
}

/**
 * Fee/VAT quote. `request()` resolves { quote, unsupported, error }:
 *  - quote: normalised quote (lines + total) from the backend;
 *  - unsupported: the backend has no quote endpoint (404/501). The confirm dialog then shows the amount and says
 *    that any fee/VAT appears on the receipt. This is NOT an error;
 *  - error: a real failure (provider down, validation, limits). The confirm dialog does not open.
 */
export function useBillQuote() {
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const request = useCallback(async (params) => {
    const id = ++seq.current
    setBusy(true)
    try {
      const quote = normalizeBillQuote(await quoteBill(buildQuoteBody(params)))
      if (!quote) return { quote: null, unsupported: true, error: null } // a half-known quote is never shown
      return { quote, unsupported: false, error: null }
    } catch (error) {
      if (isQuoteUnsupported(error)) return { quote: null, unsupported: true, error: null }
      return { quote: null, unsupported: false, error }
    } finally {
      if (mounted.current && id === seq.current) setBusy(false)
    }
  }, [])

  return { request, busy }
}

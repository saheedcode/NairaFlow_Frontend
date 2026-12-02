import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext.jsx'
import { kycQuery, walletQuery } from '../../lib/queries.js'
import { signUpload } from '../../lib/api/media.js'
import { uploadToCloudinary } from '../../lib/upload.js'
import { keys } from '../../lib/queryKeys.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { normalizeKycHub, isPendingStatus } from './adapters.js'

/** kyc/status/ as a hub model. Polls every 20s (while visible) only when a review is pending, so approvals appear on their own. */
export function useKycHub() {
  const { role, status } = useAuth()
  const enabled = status === 'authenticated' && WALLET_ROLES.includes(role)
  const q = useQuery({
    ...kycQuery(),
    enabled,
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const d = query.state.data
      const pending = d && (Object.values(d.submissions || {}).some((s) => isPendingStatus(s?.status)) || (Array.isArray(d.tiers) && d.tiers.some((t) => isPendingStatus(t?.status))))
      return pending ? 20_000 : false
    },
  })
  const wallet = useQuery({ ...walletQuery(), enabled, staleTime: 30_000 })
  const hub = useMemo(() => normalizeKycHub(q.data, wallet.data), [q.data, wallet.data])
  return { ...q, hub }
}

/** After a KYC submission: refetch status, wallet (limits move with the tier) and notifications. */
export function useRefreshKyc() {
  const qc = useQueryClient()
  return useCallback(() => Promise.all([qc.invalidateQueries({ queryKey: keys.kyc() }), qc.invalidateQueries({ queryKey: keys.wallet() })]), [qc])
}

/**
 * One file going to Cloudinary: sign -> upload -> keep the public_id. Retrying after a failed SUBMIT reuses the
 * already-uploaded file (no second upload). Changing the file clears the reference.
 * state: idle | uploading | uploaded | error
 */
export function useFileUpload(purpose) {
  const [state, setState] = useState({ status: 'idle', progress: 0, publicId: null, error: null })
  const abortRef = useRef(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      abortRef.current?.abort()
    }
  }, [])
  const patch = (p) => mounted.current && setState((s) => ({ ...s, ...p }))

  const upload = useCallback(
    async (file) => {
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      patch({ status: 'uploading', progress: 0, publicId: null, error: null })
      try {
        const payload = await signUpload({ purpose })
        const res = await uploadToCloudinary(file, payload, { signal: ctrl.signal, onProgress: (progress) => patch({ progress }) })
        patch({ status: 'uploaded', progress: 100, publicId: res.publicId })
        return res.publicId
      } catch (error) {
        if (error?.name === 'AbortError') return null
        patch({ status: 'error', error })
        return null
      }
    },
    [purpose]
  )
  const reset = useCallback(() => {
    abortRef.current?.abort()
    setState({ status: 'idle', progress: 0, publicId: null, error: null })
  }, [])
  return { ...state, upload, reset }
}

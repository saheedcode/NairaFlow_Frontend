import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/ui/Toast.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { keys } from '../../lib/queryKeys.js'
import { shouldRetry } from '../../lib/queryClient.js'
import { getErrorMessage } from '../../lib/errorMessages.js'
import { signUpload } from '../../lib/api/media.js'
import { checkFile, uploadToCloudinary } from '../../lib/upload.js'
import { getPinStatus, getPreferences, listSessions, logoutOtherSessions, revokeSession, setPin, updatePreferences, updateProfile } from '../../lib/api/auth.js'
import { listNotifications, markAllRead, markRead } from '../../lib/api/notifications.js'
import { WALLET_ROLES } from '../../routes/nav.js'
import { AVATAR_RULES, isUnsupportedError, listFrom, nextCursorOf, normalizeNotifications, normalizeProfile, normalizeSession } from './adapters.js'

function useEnabled() {
  const { role, status } = useAuth()
  return status === 'authenticated' && WALLET_ROLES.includes(role)
}

/** The signed-in user as a profile model. */
export function useProfile() {
  const { user } = useAuth()
  return useMemo(() => normalizeProfile(user), [user])
}

/**
 * A query for a feature the backend may not have. 404/405/501 mean "not supported": `unsupported` is true, nothing
 * retries, and the UI hides the feature instead of faking it. Any other failure is a real error (Retry).
 */
function useOptionalQuery({ queryKey, queryFn, staleTime = 60_000 }) {
  const enabled = useEnabled()
  const q = useQuery({
    queryKey,
    queryFn,
    enabled,
    staleTime,
    retry: (count, error) => !isUnsupportedError(error) && shouldRetry(count, error),
  })
  // `supported` means we hold data from the backend: a later failed refetch keeps it, so the feature does not vanish on a blip.
  return { ...q, unsupported: q.isError && isUnsupportedError(q.error), supported: q.data !== undefined }
}

// ---------- profile ----------
/** PATCH auth/me/ then re-read the user so the whole app (menu, KYC details) shows what the backend actually saved. */
export function useUpdateProfile() {
  const { refreshUser } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (changes) => {
      const saved = await updateProfile(changes)
      await refreshUser().catch(() => null) // the save succeeded; a failed re-read must not look like a failed save
      qc.invalidateQueries({ queryKey: keys.kyc() })
      return saved
    },
  })
}

/**
 * Avatar upload: browser checks -> media/sign/ -> straight to Cloudinary (progress) -> PATCH avatar_public_id.
 * An optimistic preview shows at once and is rolled back if anything fails. If only the PATCH failed, Retry reuses the
 * already-uploaded file instead of uploading again.
 * status: idle | uploading | saving | error | done
 */
export function useAvatarUpload() {
  const { refreshUser } = useAuth()
  const [state, setState] = useState({ status: 'idle', progress: 0, previewUrl: '', message: '', canRetry: false })
  const fileRef = useRef(null)
  const uploadedRef = useRef(null) // { file, publicId }
  const urlRef = useRef('')
  const abortRef = useRef(null)
  const mounted = useRef(true)
  const busyRef = useRef(false)

  const patch = useCallback((p) => mounted.current && setState((s) => ({ ...s, ...p })), [])
  const dropUrl = useCallback(() => {
    if (urlRef.current && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(urlRef.current)
    urlRef.current = ''
  }, [])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      abortRef.current?.abort()
      dropUrl()
    }
  }, [dropUrl])

  const start = useCallback(
    async (file) => {
      if (busyRef.current) return false
      const problem = checkFile(file, AVATAR_RULES)
      if (problem) {
        patch({ status: 'error', progress: 0, message: problem, canRetry: false })
        return false
      }
      busyRef.current = true
      fileRef.current = file
      if (!uploadedRef.current || uploadedRef.current.file !== file) {
        dropUrl()
        if (typeof URL.createObjectURL === 'function') urlRef.current = URL.createObjectURL(file)
      }
      const ctrl = new AbortController()
      abortRef.current = ctrl
      patch({ status: 'uploading', progress: 0, previewUrl: urlRef.current, message: '', canRetry: false })
      try {
        let publicId = uploadedRef.current?.file === file ? uploadedRef.current.publicId : null
        if (!publicId) {
          const payload = await signUpload({ purpose: 'avatar' })
          const res = await uploadToCloudinary(file, payload, { signal: ctrl.signal, onProgress: (progress) => patch({ progress }) })
          publicId = res.publicId
          uploadedRef.current = { file, publicId }
        }
        patch({ status: 'saving', progress: 100 })
        await updateProfile({ avatar_public_id: publicId })
        uploadedRef.current = null
        await refreshUser().catch(() => null)
        patch({ status: 'done', message: '', canRetry: false })
        return true
      } catch (error) {
        if (error?.name === 'AbortError') return false
        // Roll back the optimistic preview. The previous photo is shown again.
        // The object URL is kept only when the file is already uploaded (Retry then just re-saves it).
        if (!uploadedRef.current) dropUrl()
        patch({ status: 'error', previewUrl: '', message: getErrorMessage(error), canRetry: Boolean(fileRef.current) })
        return false
      } finally {
        busyRef.current = false
      }
    },
    [dropUrl, patch, refreshUser]
  )

  const retry = useCallback(() => (fileRef.current ? start(fileRef.current) : false), [start])
  const dismiss = useCallback(() => patch({ status: 'idle', message: '', canRetry: false }), [patch])
  return { ...state, busy: state.status === 'uploading' || state.status === 'saving', start, retry, dismiss }
}

// ---------- preferences ----------
/** auth/preferences/: flat boolean switches. Toggles apply at once and roll back (with an error toast) if the save fails. */
export function usePreferences() {
  const qc = useQueryClient()
  const toast = useToast()
  const q = useOptionalQuery({ queryKey: keys.preferences(), queryFn: ({ signal }) => getPreferences({ signal }) })
  const [pending, setPending] = useState({})

  const toggle = useCallback(
    async (key, value) => {
      const prev = qc.getQueryData(keys.preferences())?.[key]
      qc.setQueryData(keys.preferences(), (d) => ({ ...d, [key]: value }))
      setPending((p) => ({ ...p, [key]: true }))
      try {
        await updatePreferences({ [key]: value })
      } catch (error) {
        qc.setQueryData(keys.preferences(), (d) => ({ ...d, [key]: prev }))
        toast.error(getErrorMessage(error))
      } finally {
        setPending((p) => ({ ...p, [key]: false }))
      }
    },
    [qc, toast]
  )
  return { ...q, prefs: q.data, pending, toggle }
}

// ---------- sessions (signed-in devices) ----------
export function useSessions() {
  const qc = useQueryClient()
  const q = useOptionalQuery({ queryKey: keys.sessions(), queryFn: ({ signal }) => listSessions({ signal }), staleTime: 30_000 })
  const sessions = useMemo(() => listFrom(q.data).map(normalizeSession).filter(Boolean), [q.data])
  const done = () => qc.invalidateQueries({ queryKey: keys.sessions() })
  const revoke = useMutation({ mutationFn: (id) => revokeSession(id), onSuccess: done })
  const logoutOthers = useMutation({ mutationFn: () => logoutOtherSessions(), onSuccess: done })
  return { ...q, sessions, revoke, logoutOthers }
}

// ---------- transaction PIN ----------
export function usePin() {
  const qc = useQueryClient()
  const q = useOptionalQuery({ queryKey: keys.pinStatus(), queryFn: ({ signal }) => getPinStatus({ signal }) })
  const save = useMutation({ mutationFn: (body) => setPin(body), onSuccess: () => qc.invalidateQueries({ queryKey: keys.pinStatus() }) })
  return { ...q, hasPin: q.data?.has_pin === true, save }
}

// ---------- notifications ----------
export const NOTIFICATION_PAGE_SIZE = 20
export const NOTIFICATION_POLL_MS = 45_000 // 30-60s per the spec; TanStack pauses it while the tab is hidden

/**
 * notifications/ with a server-side `type` filter and cursor pagination. Refreshes every 45s while the page is visible
 * and on window focus. Keys sit under ['nf','notifications','list'] so "mark read" and money actions refresh it and the badge.
 */
export function useNotificationFeed(type) {
  const enabled = useEnabled()
  const params = type && type !== 'all' ? { type } : {}
  const q = useInfiniteQuery({
    queryKey: keys.notificationsList(params),
    queryFn: ({ signal, pageParam }) => listNotifications({ ...params, limit: NOTIFICATION_PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) }, { signal }),
    initialPageParam: '',
    getNextPageParam: (last) => nextCursorOf(last),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: NOTIFICATION_POLL_MS,
  })
  const items = useMemo(() => {
    const seen = new Set()
    return (q.data?.pages || []).flatMap((p) => normalizeNotifications(listFrom(p))).filter((n) => (seen.has(n.id) ? false : seen.add(n.id)))
  }, [q.data])
  return { ...q, items }
}

const LIST_KEY = ['nf', 'notifications', 'list']

function mapPages(data, fn) {
  if (!data?.pages) return data
  return { ...data, pages: data.pages.map((p) => (Array.isArray(p) ? p.map(fn) : p && Array.isArray(p.results) ? { ...p, results: p.results.map(fn) } : p)) }
}
const asRead = (raw) => ({ ...raw, is_read: true })

/**
 * Mark one / all notifications read. The list updates instantly; on failure it is restored and an error toast shows.
 * Either way the shell badge and every notification list are refetched from the backend afterwards.
 */
export function useNotificationActions() {
  const qc = useQueryClient()
  const toast = useToast()

  const optimistic = async (matches) => {
    await qc.cancelQueries({ queryKey: ['nf', 'notifications'] })
    const snapshot = qc.getQueriesData({ queryKey: LIST_KEY })
    const badge = qc.getQueryData(keys.unreadNotifications())
    qc.setQueriesData({ queryKey: LIST_KEY }, (d) => mapPages(d, (raw) => (matches(raw) ? asRead(raw) : raw)))
    return { snapshot, badge }
  }
  const rollback = (error, ctx) => {
    ctx?.snapshot?.forEach(([key, data]) => qc.setQueryData(key, data))
    if (ctx?.badge !== undefined) qc.setQueryData(keys.unreadNotifications(), ctx.badge)
    toast.error(getErrorMessage(error))
  }
  const settle = () => qc.invalidateQueries({ queryKey: ['nf', 'notifications'] })

  const one = useMutation({
    mutationFn: (id) => markRead(id),
    onMutate: async (id) => {
      const ctx = await optimistic((raw) => String(raw.id ?? raw.uuid ?? raw.reference) === String(id))
      qc.setQueryData(keys.unreadNotifications(), (d) => (d && Number.isInteger(d.unread_count) ? { ...d, unread_count: Math.max(0, d.unread_count - 1) } : d))
      return ctx
    },
    onError: (error, _id, ctx) => rollback(error, ctx),
    onSettled: settle,
  })
  const all = useMutation({
    mutationFn: () => markAllRead(),
    onMutate: async () => {
      const ctx = await optimistic(() => true)
      qc.setQueryData(keys.unreadNotifications(), (d) => (d && typeof d === 'object' && !Array.isArray(d) ? { ...d, unread_count: 0, ...(d.results ? { results: [] } : {}) } : d))
      return ctx
    },
    onError: (error, _v, ctx) => rollback(error, ctx),
    onSettled: settle,
  })
  return { markOne: one.mutate, markAll: all.mutate, markingAll: all.isPending }
}

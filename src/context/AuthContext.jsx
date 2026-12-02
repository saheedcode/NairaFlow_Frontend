import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import * as authApi from '../lib/api/auth.js'
import { ApiError } from '../lib/api/errors.js'
import { buildLoginUrl, clearSession, configureClient, refreshSession, setSessionExpiredHandler } from '../lib/api/client.js'
import { tokenStore } from '../lib/api/tokenStore.js'
import SessionExpiredModal from '../components/auth/SessionExpiredModal.jsx'

const AuthContext = createContext(null)
const CHANNEL = 'nairaflow-auth'

/**
 * status: 'loading' (a refresh/me call is actually in flight) | 'authenticated' | 'anonymous'
 * Tokens live in memory only, so a cold load has no refresh token: status is `anonymous` immediately (no splash, no
 * network call, no error). The splash shows only while a refresh/me call is really running.
 * bootError: set when the first-load refresh failed for a transient reason (offline/timeout/5xx).
 *            We do NOT log the user out on a network blip; the UI offers Retry.
 */
export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(() => (tokenStore.getRefresh() ? 'loading' : 'anonymous'))
  const [bootError, setBootError] = useState(null)
  const [expired, setExpired] = useState(null) // { next } while the session-expired modal is showing
  const statusRef = useRef(status)
  const channelRef = useRef(null)
  const bootstrapped = useRef(false)

  const setAuth = useCallback((nextUser) => {
    setUser(nextUser)
    setStatus(nextUser ? 'authenticated' : 'anonymous')
    statusRef.current = nextUser ? 'authenticated' : 'anonymous'
  }, [])

  const wipeLocal = useCallback(() => {
    clearSession()
    queryClient.clear()
    setExpired(null)
    setAuth(null)
  }, [queryClient, setAuth])

  // ---- first load: exchange an in-memory refresh token (if one exists) for a session ----
  const bootstrap = useCallback(async () => {
    setBootError(null)
    if (!tokenStore.getRefresh()) return setAuth(null) // cold load: nothing to refresh, so no splash and no request
    setStatus('loading')
    try {
      const ok = await refreshSession({ silent: true })
      if (!ok) return setAuth(null)
      const me = await authApi.me()
      setAuth(me)
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearSession()
        return setAuth(null)
      }
      setBootError(err instanceof ApiError ? err : new ApiError({ code: 'network_error' }))
      setStatus('anonymous')
      statusRef.current = 'anonymous'
    }
  }, [setAuth])

  useEffect(() => {
    if (bootstrapped.current) return // StrictMode runs effects twice in dev: bootstrap once
    bootstrapped.current = true
    bootstrap()
  }, [bootstrap])

  // The client records `next` from the router location (not window.location), so it is right under any router.
  const locationRef = useRef(location)
  useEffect(() => {
    locationRef.current = location
  })
  useEffect(() => {
    configureClient({ getCurrentPath: () => locationRef.current.pathname + locationRef.current.search + locationRef.current.hash })
  }, [])

  // ---- session expiry while the app is in use: modal, keep the route in `next` ----
  useEffect(() => {
    setSessionExpiredHandler(({ next }) => {
      if (statusRef.current !== 'authenticated') return
      setExpired({ next })
    })
    return () => setSessionExpiredHandler(() => {})
  }, [])

  // ---- multi-tab logout ----
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined
    const ch = new BroadcastChannel(CHANNEL)
    channelRef.current = ch
    ch.onmessage = (e) => {
      if (e.data === 'logout' && statusRef.current === 'authenticated') {
        wipeLocal()
        navigate('/login', { replace: true })
      }
    }
    return () => {
      ch.close()
      channelRef.current = null
    }
  }, [wipeLocal, navigate])

  const finishLogin = useCallback(
    async (data) => {
      const me = data?.user ?? (await authApi.me())
      queryClient.clear()
      setAuth(me)
      return me
    },
    [queryClient, setAuth]
  )

  /** POST auth/login/ (stores both tokens), then GET auth/me/. If me() fails, the tokens are dropped: never half signed in. */
  const login = useCallback(
    async ({ email, password }) => {
      await authApi.login({ email, password })
      try {
        return await finishLogin({ user: await authApi.me() })
      } catch (err) {
        clearSession()
        throw err
      }
    },
    [finishLogin]
  )

  /**
   * POST auth/google/ (stores both tokens). The response carries `user`, so auth/me/ is only called as a fallback when it
   * does not. New Google users are customers: there is no role picker. If the fallback me() fails the tokens are dropped.
   * @returns {Promise<{ user: object, created: boolean }>}
   */
  const loginWithGoogle = useCallback(
    async (idToken) => {
      const data = await authApi.googleLogin(idToken)
      try {
        const me = await finishLogin(data)
        return { user: me, created: Boolean(data?.created) }
      } catch (err) {
        clearSession()
        throw err
      }
    },
    [finishLogin]
  )

  /** POST auth/register/: tokens are stored and the user is signed in (user from the response, else auth/me/). */
  const register = useCallback(
    async (body) => {
      const data = await authApi.register(body)
      try {
        return await finishLogin(data)
      } catch (err) {
        clearSession()
        throw err
      }
    },
    [finishLogin]
  )

  const logout = useCallback(async () => {
    await authApi.logout() // POST auth/logout/ {refresh}; clears tokens + ETag cache even if the request fails
    channelRef.current?.postMessage('logout') // other tabs sign out too
    queryClient.clear()
    setExpired(null)
    setAuth(null)
    navigate('/login', { replace: true })
  }, [queryClient, setAuth, navigate])

  /**
   * End the session without navigating (used after a password reset, where the page decides where to go): a best-effort
   * server logout, then tokens, query cache and ETag cache are cleared and other tabs are told to sign out. Safe when
   * nobody is signed in.
   */
  const endSession = useCallback(async () => {
    await authApi.logout() // tolerates failure and always clears tokens + ETag cache
    channelRef.current?.postMessage('logout')
    queryClient.clear()
    setExpired(null)
    setAuth(null)
  }, [queryClient, setAuth])

  const refreshUser = useCallback(async () => {
    const me = await authApi.me()
    setAuth(me)
    return me
  }, [setAuth])

  const completePasswordReset = useCallback(
    async (data) => {
      const me = await finishLogin(data)
      return me
    },
    [finishLogin]
  )

  const acknowledgeExpiry = useCallback(() => {
    const next = expired?.next
    wipeLocal()
    navigate(buildLoginUrl(next), { replace: true })
  }, [expired, wipeLocal, navigate])

  const value = useMemo(
    () => ({
      user,
      role: user?.role ?? null,
      status,
      isAuthenticated: status === 'authenticated',
      bootError,
      retryBootstrap: bootstrap,
      login,
      loginWithGoogle,
      register,
      logout,
      endSession,
      refreshUser,
      completePasswordReset,
    }),
    [user, status, bootError, bootstrap, login, loginWithGoogle, register, logout, endSession, refreshUser, completePasswordReset]
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
      <SessionExpiredModal open={Boolean(expired)} onSignIn={acknowledgeExpiry} />
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

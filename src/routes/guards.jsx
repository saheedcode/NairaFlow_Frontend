import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import AuthSplash from '../components/auth/AuthSplash.jsx'
import Forbidden from '../pages/Forbidden.jsx'
import { buildLoginUrl } from '../lib/api/client.js'
import { nextFromSearch } from '../lib/safeNext.js'
import MerchantOnly from '../features/merchant/MerchantOnly.jsx'
import { STAFF_ONLY_ROLES, roleHome } from './roles.js'

/**
 * Shared sign-in check for every guard that needs a user. Returns the element to render instead of the page
 * (splash while a refresh/me call is in flight, the retry screen after a network blip at boot, or a redirect to
 * /login?next=<here> for anonymous users), or `null` when the user is signed in and the guard can look at the role.
 * The role comes only from the user object returned by the API. The backend still enforces everything.
 */
function useSignInGate() {
  const { status, role, bootError, retryBootstrap } = useAuth()
  const loc = useLocation()
  let blocker = null
  if (status === 'loading') blocker = <AuthSplash />
  else if (status === 'anonymous') {
    blocker = bootError ? <AuthSplash error={bootError} onRetry={retryBootstrap} /> : <Navigate to={buildLoginUrl(loc.pathname + loc.search + loc.hash)} replace />
  }
  return { blocker, role }
}

/**
 * Signed-in users only. Anonymous -> /login?next=<here>.
 * `deny`: roles sent to their own home instead. By default the staff-only roles (cashier, ops, support, compliance) never
 * see the customer dashboard and money screens.
 */
export function ProtectedRoute({ deny = STAFF_ONLY_ROLES }) {
  const { blocker, role } = useSignInGate()
  if (blocker) return blocker
  if (deny.includes(role)) return <Navigate to={roleHome(role)} replace />
  return <Outlet />
}

/** Exactly the given roles. Anonymous -> login; any other signed-in role is sent to its own home. */
export function RoleRoute({ roles }) {
  const { blocker, role } = useSignInGate()
  if (blocker) return blocker
  if (!roles.includes(role)) return <Navigate to={roleHome(role)} replace />
  return <Outlet />
}

/** One role only, everyone else signed in sees the 403 page (they asked for an area they cannot have). */
function onlyRole(allowed) {
  return function OnlyRoute() {
    const { blocker, role } = useSignInGate()
    if (blocker) return blocker
    if (role !== allowed) return <Forbidden />
    return <Outlet />
  }
}

/** Admin only. */
export const AdminRoute = onlyRole('admin')
/** Compliance only (not even admins: reviewing beneficiaries is a separate duty). */
export const ComplianceRoute = onlyRole('compliance')

/**
 * Merchant accounts only. Sits INSIDE the signed-in shell (ProtectedRoute above it already handled anonymous users and
 * staff roles), so anyone else sees an in-page "merchant accounts only" notice with the sidebar intact, not a blank redirect.
 * The backend still enforces every merchant endpoint; this only decides what the UI shows.
 */
export function MerchantRoute() {
  const { status, role } = useAuth()
  if (status === 'loading') return <AuthSplash />
  if (role !== 'merchant') return <MerchantOnly />
  return <Outlet />
}

/** Login/signup pages: signed-in users go to `next` or their role home. */
export function GuestRoute() {
  const { status, role } = useAuth()
  const loc = useLocation()
  if (status === 'loading') return <AuthSplash />
  if (status === 'authenticated') return <Navigate to={nextFromSearch(loc.search) || roleHome(role)} replace />
  return <Outlet />
}

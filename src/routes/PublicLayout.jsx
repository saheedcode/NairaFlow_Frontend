import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import ErrorBoundary from '../components/ErrorBoundary.jsx'
import { ConnectivityBanners } from '../components/shell/Banners.jsx'
import { FullPageFallback } from '../components/shell/RouteFallback.jsx'

/** Layout route for everything outside the signed-in shell (landing, auth, staff/compliance notices, 404): offline/maintenance banners + lazy fallback. */
export default function PublicLayout() {
  const { pathname } = useLocation()
  return (
    <>
      <ConnectivityBanners />
      <ErrorBoundary variant="page" resetKey={pathname}>
        <Suspense fallback={<FullPageFallback />}>
          <div key={pathname} className="page-enter">
            <Outlet />
          </div>
        </Suspense>
      </ErrorBoundary>
    </>
  )
}

import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { DashboardShell } from '../components/dashboard/DashboardLayout.jsx'
import ErrorBoundary from '../components/ErrorBoundary.jsx'
import { PageFallback } from '../components/shell/RouteFallback.jsx'

/**
 * Layout route for every signed-in screen. The sidebar, header and banners stay mounted while pages change; a page
 * that crashes shows an inline error (sidebar intact) and recovers when the user navigates elsewhere.
 */
export default function ShellLayout() {
  const { pathname } = useLocation()
  return (
    <DashboardShell>
      <ErrorBoundary variant="inline" resetKey={pathname}>
        <Suspense fallback={<PageFallback />}>
          <div key={pathname} className="page-enter">
            <Outlet />
          </div>
        </Suspense>
      </ErrorBoundary>
    </DashboardShell>
  )
}

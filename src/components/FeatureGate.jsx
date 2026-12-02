import { Suspense, lazy } from 'react'
import { isFeatureOn } from '../lib/features.js'
import { PageFallback } from './shell/RouteFallback.jsx'

const ComingSoon = lazy(() => import('../pages/ComingSoon.jsx'))

/**
 * Renders `children` when the feature is ON, otherwise the shared ComingSoon page.
 * Children are not rendered when OFF, so their queries never run and no network call is made.
 */
export default function FeatureGate({ feature, children }) {
  if (isFeatureOn(feature)) return children
  return (
    <Suspense fallback={<PageFallback />}>
      <ComingSoon feature={feature} />
    </Suspense>
  )
}

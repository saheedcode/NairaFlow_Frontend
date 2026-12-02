import { Skeleton } from '../ui/Skeleton.jsx'

/** Suspense fallback while a lazy route downloads. Page-sized skeleton inside the shell; centred spinner outside it. */
export function PageFallback() {
  return (
    <div role="status" aria-label="Loading page" className="mx-auto max-w-[1280px] space-y-6">
      <div className="flex items-center gap-4">
        <Skeleton className="h-14 w-14 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-7 w-1/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
      <Skeleton className="h-40 w-full rounded-3xl" />
      <div className="grid gap-6 md:grid-cols-2">
        <Skeleton className="h-56 w-full rounded-3xl" />
        <Skeleton className="h-56 w-full rounded-3xl" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  )
}

export function FullPageFallback() {
  return (
    <div role="status" aria-label="Loading page" className="grid min-h-screen place-items-center">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600 motion-reduce:animate-none" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  )
}

# App shell (Part 5)

How the signed-in chrome, routing and global UX fit together. Read this before adding a page.

## Route layout

```
<App>
  SkipLink, ScrollManager, RouteEffects        (title + focus, once, inside the router)
  PublicLayout   offline/503 banners + full-page lazy fallback + error boundary
    /  /login  /signup  /forgot-password  /reset-password  /staff  /compliance  *(404; /cashier forwards to /staff)
  ProtectedRoute > ShellLayout   sidebar + header + banners + <main>, inline error boundary, lazy fallback
    /dashboard/*  (customer, merchant, agent)
  AdminRoute > ShellLayout
    /admin/*
```

`ShellLayout` keeps the sidebar and header mounted while pages change. Pages still write
`<DashboardLayout>…</DashboardLayout>`; inside the shell that is a pass-through (it reads `ShellContext`), so existing
pages did not need editing. New pages in later parts should just return their content and may drop the wrapper.

## Adding a page

1. Create `src/pages/Thing.jsx` (default export).
2. Add a loader to `src/routes/lazyPages.js` (`loaders`), and a path in `PATH_LOADERS` if the sidebar links to it.
3. Add the `<Route>` in `App.jsx` under the right layout.
4. Add a sidebar entry in `src/routes/nav.js` (per role). Set `soon: true` for Coming-soon screens.
5. Add a default title in `src/lib/routeMeta.js` (or call `usePageTitle('Transaction NF-123')` for dynamic ones).
6. Make sure the page has exactly one `<h1>`: focus moves to it after navigation.

## Roles

`navSectionsForRole(role)` decides what the sidebar shows. The backend is the real authority.
Cashiers get a single "Incoming payments" entry; admins get admin sections only. Roles without a wallet
(`admin`, `cashier`) never request `wallet/`, `kyc/status/` or `notifications/`.

## Global status UI

| What | Source | Shown by |
| --- | --- | --- |
| Offline | `navigator.onLine` + `online/offline` events | `OfflineBanner` (all pages). The API client also refuses writes while offline (`ApiError.code === 'offline'`). Use `useWritesDisabled()` to disable buttons. |
| Maintenance / provider unavailable | any `503` response, tracked per endpoint, expires after 2 minutes | `MaintenanceBanner`; "Retry now" probes `<origin>/readyz/` (outside `/api/v1`) and refetches only when it is ready |
| KYC tier | `GET kyc/status/` -> `tier` | sidebar card + account menu chip |

Announcements for screen readers: `const { announce } = useToast(); announce('Message')` (polite, no visible toast).

## Coming-soon framework

`<ComingSoon feature="cards" />` (or `title` + `description` props). Register copy in `COMING_SOON` in
`pages/ComingSoon.jsx`. The page has a disabled button and no data: it can never fake a success.

## Errors

- `ErrorBoundary` wraps the whole app (page variant) and every routed page (inline variant, sidebar stays).
  It shows a reference id (the API request id when available) and never the raw error text.
- A failed lazy chunk (new deploy) shows "A new version is available" with Reload.

## Assumptions to confirm against Section A

- `kyc/status/` returns `tier` (number).

## Navigation (Part 14)

The sidebar is built per role from `routes/nav.js`. Each item names a `feature` from `lib/features.js`; when that feature is OFF
the item gets a "Soon" tag and its route renders `ComingSoon` (via `<FeatureGate>` in `App.jsx`, so nothing is fetched).
There is no notifications badge or polling, no header search and no TEST MODE banner (the contract has no `is_mock`); the
header bell is a disabled button with a tooltip. To switch a screen on: flip its flag, nothing else in the nav changes.

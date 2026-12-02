# Dashboard (Part 6)

`src/pages/Dashboard.jsx` is fully live. Every block owns its query, skeleton, empty state and error-with-Retry, so one
failing endpoint never blanks the page.

| Block | Component | Data | Notes |
| --- | --- | --- | --- |
| Balance tile | `BalanceTile` | `GET wallet/` | Shows `balance_kobo` (formatted from kobo) and `currency`. Show/hide remembered per device (`localStorage` key `nf.dashboard.balanceHidden`, convenience only, works without storage). Disabled "Add money" (Soon). No wallet number: the contract has none. |
| Received / Sent / Transactions | `ActivityTiles` | `GET transactions/?from=<30 days ago>&limit=200` | Display-only sums of **successful** rows. Counts show `N+` and a note when the backend has more rows. |
| Wallet-not-active banner | `FrozenBanner` | `wallet.status !== 'active'` | Banner names the backend status; money quick actions become disabled tiles with an explanation. |
| Limits | `LimitsCard` | `GET wallet/` | `limits` (daily limit, max balance, per transaction; `null` = "No per-transaction limit"), `daily_outflow_kobo`, `remaining_daily_limit_kobo`; progress bar of outflow vs daily limit (display only, `usagePercent`). |
| Verification | `KycCard` | `GET kyc/status/` | `tier`, `tier_name`, `status`, `verification`, `next_tier` (null = highest tier). `limits`, `verification` and `next_tier` shapes are read defensively: only fields present are shown; an unknown `next_tier` shape shows just a generic line. No requirements list (the contract has none). |
| Quick actions | `QuickActions` | none | Live: Send to bank, Statement (`/dashboard/statement`, page built in Part 20), Transactions. "Soon" (disabled, driven by `lib/features.js`): Send to Naira user, Add money, Airtime, Pay bills. |
| Recent transactions | `RecentTransactions` | `GET wallet/transactions/?page_size=5` | Description (or a readable type label), signed amount by `direction`, status pill (successful / reversed; reversed amounts are struck through), relative date (exact Lagos time on hover), empty state, link to Transactions. |
| Overview chart + activity tiles | `OverviewCard`, `ActivityTiles` | `GET wallet/transactions/?date_from&date_to&page_size=100` | Sums successful rows per Lagos day. If the backend has more rows than the page (`next` or `count` above the rows), the tiles say "latest activity", the chart covers only the days the rows span, and "Showing latest activity" is displayed. Nothing is extrapolated. The Transactions tile shows the backend `count`. Hidden when there is nothing to plot (no successful rows, or a span of one day). |
| Unread chip | `Dashboard.jsx` | `useUnreadCount()` | Shown only when > 0. |

## Refresh
All queries live under `['nf','wallet'|'transactions'|'kyc']`, so `invalidateAfterMoneyAction()` refreshes them after
any money action. Wallet, KYC and transactions also refetch on window focus.

## Where the guesses live
Section A was not available, so field names are tolerant guesses isolated in
`src/features/dashboard/adapters.js` (`normalizeWallet`, `normalizeKyc`, `normalizeTransaction`, `buildOverview`).
Components never read raw API fields. If the backend differs, change that one file.

Unknown direction (money in/out) renders **without a sign** and is excluded from totals rather than guessed.

## Overview chart
`OverviewChart` now takes integer kobo and scales its y-axis to the data (it used to assume a ₦300k ceiling).
Labels and tooltip are formatted from kobo.

## `/dashboard/kyc`
Registered as a Coming-soon page until Part 13 builds the real screens, so the upgrade CTA never 404s.

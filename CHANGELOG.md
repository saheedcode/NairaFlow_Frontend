# Changelog

## [Unreleased] - Contract-backed statements, withdrawals and production wiring

- Added the `/dashboard/statement` preview and backend CSV download against `wallet/statement/`.
- Replaced the active bank-transfer screen with a customer beneficiary + bank-withdrawal flow using documented banks, beneficiary, quote, withdrawal, cursor history and detail routes. Amounts remain integer kobo; account numbers are cleared and are not cached.
- Added admin earnings withdrawal and compliance beneficiary review screens for documented endpoints. Admin payout configuration and the missing second-admin/pending-review queues are disclosed rather than simulated.
- Removed the unsupported admin earnings series chart and aligned the earnings summary to the five documented kobo fields.
- Made profile, settings and KYC screens read-only/limited to supported behavior; password reset remains available while signed in.
- Tightened API origin validation, added deployment/testing documentation and static-hosting defaults.

## [Unreleased] - Frontend realignment, Part 19 (transaction details dialog and page export)

- **Details dialog replaces the detail page.** Each row on `/dashboard/transactions` is now a single button that opens a dialog built from the row already fetched (no request). It shows id, reference, date, type, direction, amount, balance after, description and status; missing values show a dash. Copy reference works; "Print / Save as PDF" prints only the receipt; "Report a problem" is disabled with a note that disputes are not available yet. Focus is trapped in the dialog, Escape/Close closes it and focus returns to the row. The description is rendered as plain text.
- **Print:** `Modal` gained a `printable` prop and `index.css` print rules so the receipt prints in full from inside the dialog, with no app chrome.
- **CSV export ("Export this page") reviewed:** stays injection-safe (`=`, `+`, `-`, `@`, tab, CR, also after leading whitespace, prefixed with `'`) and limited to the loaded page; the Description column now uses the backend `description` instead of the on-screen fallback label. More injection tests added.
- **Removed:** `pages/TransactionDetail.jsx` and its test (they called the non-existent detail endpoint), the `/dashboard/transactions/:reference` route and lazy entry, `features/transactions/DetailBlocks.jsx` (receipt, status notice, share, polling notice), `useTransactionDetail` and its poll constants, `shareText`. `StatusTimeline` moved into the dispute blocks, its only user, until Part 37 deletes the dispute screens. `detailPath()` now points at the list.
- Tests: 8 new dialog tests in `Transactions.test.jsx` (every field, credit/reversed, missing values, focus trap and return, copy, disabled report button, print structure, plain-text description), 3 new CSV tests; fixed a duplicate-text flake in the paging test.
- Docs: `docs/FRONTEND-TRANSACTIONS.md` rewritten for the dialog.
- Not done here (other parts): statement page (Part 20); dispute screens still compile but are unreachable (Part 37).

## [Unreleased] - Frontend realignment, Part 18 (transactions list)

- **Transactions page rebuilt on `GET wallet/transactions/` only.** Filters: direction (in/out), type, status (successful/reversed), date_from, date_to. Page-number pagination (`page`, `page_size` 20/50/100) with Previous/Next, "Page X of Y" and "Showing 21-40 of 87". Everything is URL-synced both ways: `?direction=&type=&status=&date_from=&date_to=&page=&page_size=`. Junk values in the URL are ignored; changing a filter or the page size goes back to page 1; old params (`search`, `from`, `to`, `reference`, `cursor`) are dropped.
- **Type dropdown has no hardcoded enum:** "All types" plus the types seen in loaded rows (kept for the life of the page) and the one in the URL.
- **Date range:** `date_from` must be on or before `date_to`. A reversed range is no longer swapped: it shows a message, marks both inputs invalid and sends no request until fixed.
- **States:** skeleton, empty (with and without filters), error + Retry, "That page doesn't exist" (DRF 404 for a page past the end) with a way back to page 1. The current rows stay on screen (dimmed, paging disabled) while the next page loads.
- **Rows** show description, reference, date, type, amount, balance after and a status pill (Fee column removed: not in the contract). Rows are no longer links (no detail endpoint; Part 19 adds the panel). The `?reference=` redirect to the old detail page is gone.
- **Removed:** text search (and the Search field), cursor "Load more", the six-status filter, the hardcoded type list, 10s in-flight polling, the "Fund wallet" empty-state CTA, `TRANSACTION_SEARCH_PARAM`.
- **Export:** now "Export this page (N)", columns match the contract (adds Balance after; no Counterparty or Fee). Still injection-safe; Part 19 reviews it.
- **Code:** new `usePageQuery`-based `useTransactionPage` and `useTypeOptions`; adapters gain `listStateFromParams`, `paramsWithList`, `rangeErrorOf`, `walletListParams`, `typeOptions`, `rangeText`. `apiParamsFromFilters`, `datePresets`, `activePresetId`, `isDayKey` and `SEARCH_MAX` stay because the admin commission screens still import them (removed in Parts 35-38).
- Tests: adapter tests (URL parse/write/round trip, page and size limits, range check, params, type options, range text); `Transactions.test.jsx` rewritten against the real contract (URL sync both ways, exact request params, page navigation and page size, invalid range with no request, 404 past the end, empty and error states, rows kept while loading, export). `TransactionDetail.test.jsx` still mocks the old path and is rebuilt in Part 19.
- Docs: `docs/FRONTEND-TRANSACTIONS.md` list section rewritten.

## [Unreleased] - Frontend realignment, Part 17 (recent transactions and overview chart)

- **Recent transactions:** `GET wallet/transactions/?page_size=5`. Each row shows the `description` (or a readable label for `type`), a signed amount from `direction` (`in` +, `out` -, anything else no sign), a status pill, and a relative date ("5 min ago", "Yesterday", ...) with the exact Lagos time in the tooltip (`<time>`). Reversed amounts are struck through. Empty state and the "Fund your wallet" CTA are gone (done in Part 15); error shows Retry.
- **Overview and tiles:** `GET wallet/transactions/?date_from&date_to&page_size=100` (Lagos calendar, last 30 days). If there is more than one page (`next`, or `count` above the rows returned) the tiles say "latest activity", the chart covers only the days the fetched rows span (a missing day is unknown, not zero), and the card shows "Showing latest activity (Nov 20 to Nov 28)". No extrapolation. The Transactions tile shows the backend `count`. The chart is hidden when there is no successful row or the rows span a single day; the screen-reader table stays. An error is still not "no data".
- **Adapter:** `normalizeTransaction` reads only contract fields (`id`, `reference`, `type`, `direction` in|out, `amount_kobo`, `balance_after_kobo`, `description`, `status`, `created_at`); the guessed counterparty / entry_type / narration fields are gone. New `hasMorePages`; `buildOverview` takes `partial` and returns `hasChart` and `covered`. New `formatRelative` in `lib/dates.js`. `OVERVIEW_LIMIT` (200) became `OVERVIEW_PAGE_SIZE` (100).
- Tests: adapter (contract row, direction, `hasMorePages`, partial overview spans, single-day, nothing successful), `formatRelative`, and `Dashboard.test.jsx` (contract rows and pills, relative dates, exact query parameters, "Showing latest activity", backend count, no chart for a one-day span). Transactions, Send and TransactionDetail tests still mock the old `transactions/` path; they are rebuilt in Parts 18, 19 and 25.

## [Unreleased] - Frontend realignment, Part 16 (limits card and KYC tier card)

- **Limits card (new, `LimitsCard`):** all from `wallet/` in kobo: daily limit, max wallet balance, per-transaction (`null` shows "No per-transaction limit"), sent today (`daily_outflow_kobo`) and remaining today (`remaining_daily_limit_kobo`), with an accessible progress bar (`role="progressbar"`) of outflow vs daily limit. The percentage is display only (`usagePercent`: BigInt, integer, capped at 100, no bar when the limit is 0 or unknown). Own loading skeleton and error + Retry.
- **KYC card (`KycCard`):** now "Verification" from `kyc/status/`: tier chip, tier name, status, verification, and `next_tier` (null = "highest verification tier"). `next_tier`, `limits` and `verification` are read defensively: only fields that are present and valid are shown; an unknown `next_tier` shape shows "A higher tier is available" with nothing invented. The guessed "requirements" list and the "Upgrade to Tier N" button are removed (the link now reads "View verification details").
- **Adapter:** `normalizeKyc` reads `{kobo, naira}` money objects (`moneyObjKobo`), `tier_name`, `verification`, `daily_outflow`, `remaining_daily_limit` and the new `nextTier` object; limits and usage prefer the integer-kobo `wallet/` values and fall back to `kyc/status/`, so Send, Profile and the KYC hub keep working. Removed: `requirements`, `MAX_TIER`, the guessed key names (`daily_remaining_kobo`, `per_transaction_limit_kobo`...). `normalizeWallet` now returns normalized `limits`, `dailyOutflowKobo`, `remainingDailyKobo`.
- Tests: adapter tests (money objects, wallet precedence, null per-transaction, bad values, next_tier shapes, `usagePercent`); `Dashboard.test.jsx` (limits card values and bar, cap at 100, zero limit, per-transaction amount, error + Retry for each card, next_tier null/name-only/unknown); the Merchant dashboard test looks for the new "Verification" heading.

## [Unreleased] - Frontend realignment, Part 15 (wallet card and quick actions)

- **Wallet adapter (`normalizeWallet`)** now reads only contract fields: `balance_kobo`, `balance_naira`, `currency`, `status`, `tier`, `limits`. New `active` flag (`status` empty or `active`); `frozen` is kept as `!active`, so any non-active status (frozen, suspended...) blocks money actions. `wallet_number` and `is_mock` are no longer read.
- **Balance card:** shows the kobo balance and currency, show/hide toggle unchanged, a non-active status chip, and a disabled "Add money" button tagged Soon with the funding explanation. The wallet-number row and copy button are removed (also from the Profile account tab).
- **Banner:** `FrozenBanner` takes the backend `status` ("Your wallet is suspended") and says money actions are unavailable until the wallet is active.
- **Quick actions:** Send to bank, Statement and Transactions are live; Send to Naira user, Add money, Airtime and Pay bills are disabled tiles with a "Soon" tag, driven by `isFeatureOn`. While the wallet is not active only the money action (Send to bank) is disabled; Statement and Transactions stay available. The "Fund your wallet" empty-state CTA is removed.
- **Note:** the Statement tile links to `/dashboard/statement`, which is built in Part 20 (until then it shows the not-found page).
- Tests: `adapters.test.js` (real fields, non-active statuses, no `wallet_number`/`is_mock`), `Dashboard.test.jsx` (real wallet payload, quick-action links and Soon tiles, disabled Add money, banner for frozen/suspended/active, no wallet number). The dashboard transaction mocks now use `wallet/transactions/`.

## [Unreleased] - Frontend realignment, Part 14 (navigation, removed shell features, banners)

- **Nav from flags:** every item in `routes/nav.js` names a `feature`; `navSectionsForRole` resolves `soon` from `lib/features.js` (a `soon: true` on the item forces the tag for a screen not built yet, e.g. admin Withdrawals until Part 32). New OFF flags `cards`, `loans`, `business`. Customer: Dashboard, Transactions, Send Money, Profile, Verification, Settings, Help are live; Pay Bills, Airtime, Fund Wallet, Cards, Loans, Notifications, My Reports are "Soon". Merchant Business entries and every unsupported admin screen are "Soon"; admin earnings stay live. Unknown roles get the customer set (no admin or staff items).
- **Routes:** flagged-off pages (bills, airtime, funding, notifications, disputes x3, merchant Stores, admin commissions x2) are wrapped in `<FeatureGate>` and render `ComingSoon` with no network call. `ComingSoon`'s "Back to dashboard" goes to the role's own home (admins land on `/admin`).
- **Removed:** the unread-notifications polling hook (`useUnreadCount`, `unreadCountFrom`), the sidebar/bell unread badges and the dashboard "N unread" pills; the header Transactions search (no text-search parameter exists); the TEST MODE banner and `useWalletSummary` (the contract has no `is_mock`). The bell is now a disabled button with a "not available yet" tooltip.
- **Banners:** offline and 503 maintenance remain on public pages and in the shell; "Retry now" probes `/readyz/` through the health helper and only refetches when the server is ready.
- **Deleted tests** for pages that are now unreachable (PayBills, BuyAirtime, FundWallet, Notifications, Disputes, Stores, AdminCommissions, AdminCommissionSettings). The page, hook, adapter and API-module code for them is deleted in Parts 35, 37 and 38.
- Tests: `nav.test.js` rewritten (soon follows the flags, every `feature` key exists, no badges); `shell.test.jsx` updated (disabled bell with no request, no search, no TEST MODE even with `is_mock`, gated routes make zero requests, admin ComingSoon back link); `Dashboard.test.jsx` and `AdminHome.test.jsx` adjusted.

## [Unreleased] - Frontend realignment, Part 13 (roles, landing and guards)

- **Roles:** `routes/roles.js` now covers all eight backend roles. Landing: customer/merchant/agent -> `/dashboard`, admin -> `/admin`, compliance -> `/compliance`, ops/support/cashier -> `/staff`. Unknown, missing or prototype-looking roles (`constructor`, `__proto__`) fall back to `/dashboard` with the customer label and never get admin or staff items. The role is read only from the user object returned by the API. New exports: `STAFF_ONLY_ROLES`, `STAFF_ROLES`, `isKnownRole`.
- **Guards (`routes/guards.jsx`):** one shared sign-in check (splash, boot-error retry, redirect to `/login?next=`). `ProtectedRoute` now denies the staff-only roles by default (they go to their own home, so ops/support/cashier/compliance never see customer money screens). `RoleRoute(roles)` redirects other roles home; `AdminRoute` and the new `ComplianceRoute` (compliance only, not even admins) show the 403 page to everyone else; `GuestRoute` is unchanged. `MerchantRoute` is untouched (removed with the merchant code in Part 38).
- **New `/staff` page** ("Your tools are not available yet") for ops, support and cashier, and `/compliance` landing (same component, compliance copy; Part 36 replaces it with the review form). Neither calls the API. `/cashier` forwards to `/staff`; the placeholder cashier route was removed. The sidebar data for these roles points at the new pages (full per-role navigation is Part 14).
- **403 handling:** `ErrorState` shows a calm "You don't have access to this" state with no Retry button for any 403 (retrying cannot help, and there is no toast). On the dashboard, `wallet/` answering 403 or 404 shows the role's "This dashboard is for wallet accounts" state instead of a screen of error tiles.
- Tests: new `routes/roles.test.js` and `routes/guards.test.jsx` (landing for all 8 roles, unknown role, each guard, staff pages make no wallet/KYC requests, 403/404 rendering); `nav.test.js`, `auth.test.jsx` and `Stores.test.jsx` updated from `/cashier` to `/staff`.

## [Unreleased] - Frontend realignment, Part 12 (Google sign-in)

- **Contract:** `POST auth/google/ {id_token}` -> `{user, access, refresh}`. `googleLogin` stores **both** tokens (a 2xx missing either is an `invalid_response`, nothing stored). `AuthContext.loginWithGoogle` uses the returned `user` and does **not** call `auth/me/`; `auth/me/` is only a fallback when the response has no `user`, and the tokens are dropped if that fallback fails. New Google users are customers (no role picker). The unsupported `is_new_user`/`new_user` guesses were removed.
- **Errors (shown by `GoogleAuth` itself, the pages no longer pass `onError`):** 409 -> "This email is already linked to a different Google account." with a "Sign in with your password" link; 400/401 -> one generic "Google sign-in failed. Please try again." (server text never shown); 429 -> "Too many Google sign-in attempts. Try again in Ns." from `Retry-After`, and Google callbacks are ignored while the countdown runs; offline/timeout/5xx -> the safe ApiError message.
- **Fallbacks:** the button is hidden (and the Google script never requested) when `VITE_GOOGLE_CLIENT_ID` is empty. A blocked or offline script, a script that does not load within 10 s (new timeout in `lib/google.js`, retryable), or an exception while GIS sets up the button shows a visible "Google sign-in could not load..." message. Only the public client id is used; there is no client secret anywhere. Nothing (credential, tokens) is logged.
- Tests: `GoogleAuth.test.jsx` rewritten against the real contract (both tokens stored, no `auth/me/`, `next` honoured, 409/400/401/429/network/invalid response, hidden without client id, dismissed popup, blocked script, GIS setup error, no secrets in the console); new `lib/google.test.js` (timeout, blocked, retry); extra `auth.tokens.test.js` case for a missing refresh token. The old envelope-shaped 409 case was removed.

## [Unreleased] - Frontend realignment, Part 11 (reset password)

- **ResetPassword:** reads `uid` and `token` from `/reset-password?uid=...&token=...`. If either is missing or empty it shows "This reset link is invalid or expired" with a link to request a new one and never calls the API. Both values are kept in memory only and removed from the address bar immediately (router `replace`, so they are not left in history); they are never logged or rendered. A newer link opened in the same tab replaces the old one.
- **Form:** new password + confirmation with the strength meter and client-side match/strength validation. `POST auth/password-reset/confirm/ {uid, token, password, password_confirm}`.
- **Backend errors:** `password` / `password_confirm` errors show on their fields; `non_field_errors` and 429 (with the wait time) show at form level; a `token`/`uid` error, an `invalid_token`/`token_expired` code, or a 400 whose message says the link is invalid or expired switches to the "request a new link" state. A network failure keeps the form and the typed passwords for another try.
- **On success:** the whole client session is cleared (best-effort server logout, tokens, query cache, ETag cache, other tabs signed out) via the new `AuthContext.endSession()`, the user is **not** signed in, and they go to `/login`, which shows "Your password has been updated. Sign in with your new password."
- **Signed-in users** can open and use the page (the link may be for another account); they see a note that they will be signed out afterwards.
- Tests: new `pages/ResetPassword.test.jsx` (missing/partial/empty params make no request, uid/token stripped from the URL and still sent, validation, double-click, success to `/login` without sign-in, signed-in user signed out with caches cleared and the refresh token revoked, logout failure tolerated, field/non-field/token/uid/detail errors, 429, network failure, no secrets in the console or DOM, keyboard journey). The old `AccountEmail.test.jsx` (stale reset path) was deleted.

## [Unreleased] - Frontend realignment, Part 10 (forgot password)

- **ForgotPassword:** one email field, `POST auth/password-reset/ {email}` (public, no token). The email is trimmed and lower-cased before sending.
- **No account leak:** the same "Check your email / If an account exists for that email, we've sent a reset link" confirmation is shown on 202 **and** on any other response that is not a network failure or a 429 (404, a 400 about the email, 5xx). The page never says an account was not found.
- **Errors shown only for:** a missing or malformed email typed on the page (nothing is sent), a network failure/timeout ("We couldn't reach the server", the form stays usable, no cooldown), and 429 (message plus a countdown from `Retry-After`, or from the seconds in DRF's throttle text).
- **Cooldown:** 60 seconds (`RESEND_COOLDOWN_SECONDS`) with `useCountdown` after every request; the resend button shows "Send again in Ns" and cannot send while it runs. A double-click sends once. Nothing is written to the console.
- Login's "Forgot Password?" link points to `/forgot-password` (unchanged, now covered by a test).
- Tests: new `pages/ForgotPassword.test.jsx` (validation, 202, 404/400/500 give the identical confirmation, 429 with and without `Retry-After`, countdown end, network failure then retry, resend cooldown, double-click, no console leak, Login link). The stale ForgotPassword cases that mocked the old `auth/forgot-password/` path were removed from `AccountEmail.test.jsx`; its ResetPassword cases still target the old reset path and are replaced in Part 11.

## [Unreleased] - Frontend realignment, Part 9 (logout, bootstrap, expiry, user cleanup)

- **Bootstrap:** tokens are memory-only, so a cold load has no refresh token. `AuthProvider` now starts as `anonymous` immediately in that case (no splash, no network call, no error); the splash shows only while a refresh/`auth/me/` call is really in flight. A network/5xx failure with a token held still offers "Try again".
- **Calm re-sign-in:** when `ProtectedRoute` sends someone to `/login?next=...`, the page shows "Please sign in again to continue." (a status line, not an error).
- **Logout:** `POST auth/logout/ {refresh}`, then always clears tokens, query cache and ETag cache, broadcasts to other tabs, and navigates to `/login`; a failing request is tolerated.
- **User object:** `PublicUser` is `{id, email, phone, full_name, role}`. Removed reads of `email_verified`, `phone_verified` and avatar from `normalizeProfile`; removed the "Email verified" chip, verified badges and verification rows on Profile; the header avatar uses initials from `full_name`.
- **Deleted:** `pages/VerifyEmail.jsx`, `components/auth/CheckEmail.jsx`, the `/verify-email` route, its lazy page and route title, `auth.verifyEmail`/`resendVerification`, `looksLikePhone`, the `identifier`/`email_or_phone` error aliases, and the verify-email case in `safeNext`. `auth/verify-email/` and `auth/resend-verification/` remain only in the `UNAVAILABLE` list (contract check, never called).
- Tests: cold load is anonymous with zero requests, calm sign-in message, logout body `{refresh}` and cleared state, multi-tab logout; Profile and adapter tests updated; verify-email tests removed.

## [Unreleased] - Frontend realignment, Part 8 (register)

- Sign-up form: full name, email, phone, password and **confirm password** (matched client-side; strength meter kept). The Personal/Business selector and `account_type` are gone: registration always creates a customer.
- `POST auth/register/ {email, phone, full_name, password, password_confirm}` -> 201 `{user, access, refresh}`: both tokens are stored in memory, the user is set (from the response, else `auth/me/`; tokens are dropped if that fails) and the app goes to the role home (`/dashboard`). No check-email screen, no verification step.
- Phone format: the contract example is `2348000000000` (digits with country code, no `+`). `toApiPhone()` in `lib/phone.js` converts `0803...`, `+234 803...`, `803...` and `234803...` to that; invalid numbers are blocked client-side, and server phone errors show on the phone field. `normalizeNgPhone` (E.164) is unchanged for other screens.
- Backend `password_confirm` errors map onto the Confirm field.
- Tests: `Signup.test.jsx` rewritten (no account selector, validation, mismatch, success with tokens + dashboard, phone formats, `auth/me/` fallback, backend field errors, double click sends once); `toApiPhone` table; two `register` cases in `auth.tokens.test.js`.
- `CheckEmail` and verify-email code are not used by signup any more; they are removed in Part 9.

## [Unreleased] - Frontend realignment, Part 7 (login)

- Login form is now Email (`type=email`, `autocomplete=username`) + Password (`autocomplete=current-password`) with client-side validation (required, email format). `identifier`, phone normalisation, the unverified-email "Resend" link and the dead "Remember me" code are gone.
- `POST auth/login/ {email, password}` stores BOTH tokens in memory, then `GET auth/me/` loads the user; redirect goes to a safe `?next=` (open-redirect guard) or the role home. A 200 without both tokens is an `invalid_response`; if `auth/me/` fails after login the tokens are dropped (never half signed in).
- 400/401 always show "Incorrect email or password." (never which one). 429 shows the Retry-After message and locks the button with a countdown. Network errors show the retry message.
- `authApi.login` and `AuthContext.login` take `{ email, password }` (no alias).
- Tests: `pages/Login.test.jsx` rewritten (field attributes, validation, tokens + me + next, role home, unsafe `next` values, 400/401 generic, 429, network error, me failure, password not logged); one new case in `auth.tokens.test.js`.

## [Unreleased] - Frontend realignment, Part 6 (feature flags, ComingSoon, health helper)

- `lib/features.js`: frozen `FEATURES` registry (ON: auth, dashboard, wallet, transactions, statement, kycStatus, bankWithdrawals, adminEarnings, complianceReview; OFF: every feature in the not-implemented list), `FEATURE_INFO` (title + one-sentence reason per OFF feature) and `isFeatureOn` (unknown keys are OFF).
- `components/FeatureGate.jsx`: renders children when ON, otherwise the shared ComingSoon page; children never mount when OFF, so no network call is made.
- `pages/ComingSoon.jsx` reads `FEATURE_INFO` for any feature key (existing `cards`, `loans`, `business` entries unchanged); it already offers "Back to dashboard".
- `lib/api/health.js`: `checkHealth('healthz'|'readyz')` and `checkService()` call `<origin>/healthz/` and `/readyz/` (outside `/api/v1`, no auth, no credentials, 8s timeout, never throw). Used only by the footer "Service status" button (one check per click) and the maintenance banner's "Retry now" (probes `/readyz/`, refetches only when ready, otherwise announces it is still unavailable). No polling.
- MSW default handlers answer `healthz` and `readyz`.
- Tests: `lib/features.test.jsx`, `lib/api/health.test.js`, `components/Footer.test.jsx`.

## [Unreleased] - Frontend realignment, Part 5 (error parsing and messages)

- `lib/api/errors.js`: `parseErrorBody` now reads the DRF shapes: `{detail}`, `{detail, code}` (incl. SimpleJWT `token_not_valid`), `{field:[msgs]}`, `{non_field_errors:[..]}`, arrays of strings and nested field errors (dotted paths such as `profile.phone`, `items.1.name`; the parent key carries the first nested message). `error.fields` is `field -> first message`; `non_field_errors` becomes the form-level `serverMessage`, never a field.
- All server text goes through `cleanText` (plain text, control characters stripped, 300 chars max, HTML-looking text dropped), so an HTML error page can never reach a user. The legacy `{error:{...}}` envelope is still tolerated for old fixtures only.
- New helpers: `isUnknownOutcomeFor({method,status,code})` (timeout, network error, 502/504 on non-GET; client uses it), `retryAfterFromText` (DRF "Expected available in N seconds" when the `Retry-After` header is missing), `cleanText`.
- `errorMessages.js`: friendly copy for 400, 401 (incl. `token_not_valid`, `not_authenticated`), 403, 404, 409 (`conflict`), 429 (Retry-After seconds, singular/plural), 5xx (503 reads as "temporarily unavailable"), offline, timeout, network_error. DRF stock details ("Not found.", ...) are replaced by our status copy; specific backend text for unknown 4xx codes is still shown; 5xx never shows server text. `invalid_credentials` no longer mentions phone.
- Tests: `lib/api/errors.test.js` (each shape, 429 header and text fallback, unknown-outcome flags, HTML page not leaked, message table).

## [Unreleased] - Frontend realignment, Part 4 (pagination and download helpers)

- `lib/api/pagination.js`: `fetchPage` (page-number lists) and `fetchCursor` (cursor lists). The `page` / `cursor` value is parsed out of `next` / `previous` with URL parsing; links on any other host are rejected (`invalid_response`) and never followed.
- `hooks/usePaginatedQueries.js`: `usePageQuery` (keeps the previous page while loading) and `useCursorList` (`useInfiniteQuery` with flattened `items`).
- `lib/api/download.js`: `download(path, params)` -> `{ blob, filename }` and `saveBlob`. Authenticated and refresh-aware; the Blob is untouched; filename from `Content-Disposition` (sanitised) with a fallback.
- `client.js`: `request` gains `as: 'blob'` and `accept`; blob responses skip the ETag cache. Exported `getApiBase()`.
- New friendly message for `invalid_response`. `docs/API-CLIENT.md` documents the helpers; `docs/BACKEND-GAPS.md` started (CORS-exposed headers, link host).
- Tests: `pagination.test.js`, `download.test.js`, `usePaginatedQueries.test.jsx`.

## [Unreleased] - Frontend realignment, Part 3 (client core, token store, refresh rotation)

- `tokenStore` now holds `{ access, refresh }` in memory only, with atomic `set`, `get` (copy), `getAccess`, `getRefresh`, `clear`, `subscribe`.
- Refresh is `POST auth/refresh/` with `{ refresh }`; both rotated tokens are stored together. Concurrent 401s share one call, and the next refresh uses the new refresh token. A late 401 from before a rotation retries without a second refresh. 400/401 = definitive logout; network/timeout/5xx/429 keep the session; no refresh token = no session, no network call.
- Removed `credentials: 'include'` (Bearer only). `pickAccess` replaced by `pickTokens` (requires both tokens; no guessing at `access_token`/`token`).
- `auth.js`: login/google store both tokens (and clear the ETag cache); `logout()` sends `{ refresh }`, never refreshes, always clears local state. Added request option `refreshOn401`. `login` accepts `email` (with `identifier` as a temporary alias until Part 7).
- Test helpers: `mockSession()` seeds a refresh token (a cold load has none) and the refresh mock returns a rotated pair; `mockAnonymous()` clears tokens.
- Tests: rewritten refresh tests in `client.test.js`; new `auth.tokens.test.js` (token store, login/google/logout, ETag clearing, and a spy on `Storage.prototype` and `document.cookie` that fails if browser storage is touched).

## [Unreleased] - Frontend realignment, Part 2 (environment and base URL)

- `src/lib/env.js`: `VITE_API_URL` is the origin only. New rejection for a value ending in `/api/v1`; a rejected URL yields an empty `apiBase`, so no request is ever sent to a guessed address.
- `env.js` now reads the three variables by name instead of passing the whole `import.meta.env`, which would have bundled every `VITE_` variable.
- Production build with an invalid config: `console.error` plus a full-page `ConfigBanner` on API-dependent routes (`ConfigGate` in `App.jsx`). Marketing pages stay alive. The API client throws a `config_error` instead of calling the network.
- `.env.example`, README env section and `vite.config.js` comments updated (no cookie/proxy wording left over).
- Tests: `env.test.js` (all validator cases, bundle hygiene), `ConfigBanner.test.jsx`, `api/config.test.js`. The `parseEnv` block moved out of `smoke.test.jsx`.

## [Unreleased] - Frontend realignment, Part 1 (endpoint registry)

- `src/lib/api/endpoints.js` now holds only the 25 real backend routes from `docs/FRONTEND-API-ROUTES.md`, each commented with method and access level. All `(assumed)` entries are gone.
- Added an `UNAVAILABLE` list (routes the backend does not implement). It is read only by tests and the Part 49 contract check, never by app code.
- Deleted `src/lib/api/legacy.js` (`orderCard`). Api functions for endpoints that do not exist now come from `notAvailable()` (`src/lib/api/unavailable.js`): they reject with a 501 `not_implemented` ApiError and never touch the network. Callers are removed in later parts.
- Repointed real routes: `bank/banks/`, `bank/beneficiaries/`, `wallet/transactions/`, `admin/earnings/` (+ beneficiaries, withdrawals, approve, reject), `auth/password-reset/` and `auth/password-reset/confirm/`.
- Copied the backend contract to `docs/FRONTEND-API-ROUTES.md`. MSW default handlers now mirror real routes only.
- Tests: `endpoints.test.js` (every EP path is a contract route; `UNAVAILABLE` is never imported or used as a literal by api modules) and `unavailable.test.js`.

## Unreleased

### Added (Part 1: foundation)
- `docs/FRONTEND-AUDIT.md`.
- Tooling: Vitest + React Testing Library + MSW, ESLint 9 (react, react-hooks, jsx-a11y), Prettier. Scripts: `lint`, `test`, `test:run`, `format`.
- `@tanstack/react-query` dependency (wired in Part 3).
- `src/lib/env.js` with validation of `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_APP_ENV`; `.env.example`.
- Vite dev proxy `/api`, vendor chunking, production build settings.
- Folder structure: `hooks/`, `context/`, `components/ui/`, `features/`, `routes/`, `test/`.
- `.gitignore`.

### Added (Part 2: API client)
- `src/lib/api/` client with refresh, timeout, retry, ETag, ApiError, per-domain modules; `src/lib/errorMessages.js`; `docs/API-CLIENT.md`; MSW tests.

### Added (Part 3: primitives)
- `lib/money.js`, `lib/idempotency.js`, `lib/statuses.js`, `lib/clipboard.js`, `useIdempotentSubmit`, `useTransactionPolling`, TanStack Query setup, `components/ui/*`, `docs/FRONTEND-PRIMITIVES.md`, tests.

### Added (Part 17: admin earnings, commission history, commission settings)
- `features/admin/*`: `adapters.js` (every backend field guess; bps <-> percent with string maths), `useAdminData.js`, `EarningsBlocks.jsx`, `CommissionBlocks.jsx`, `RateBlocks.jsx`, `AdminShared.jsx`, `csv.js`; pages `AdminHome`, `AdminEarnings`, `AdminCommissions`, `AdminCommissionSettings`; routes `/admin`, `/admin/earnings`, `/admin/commissions`, `/admin/commission-settings` (other `/admin/*` stay a placeholder for Parts 18/19).
- Platform earnings: six tiles from kobo, by-source breakdown, daily/monthly bar chart with a screen-reader table, refresh + last-updated, per-block loading/error/403 states.
- Commission history: URL-synced filters, cursor pagination, row detail, injection-safe CSV.
- Commission settings: rate shown as %, required reason, range validation, old -> new confirm, audit history.
- New endpoints (**assumed**, marked in `lib/api/endpoints.js`): `admin/earnings/series/`, `admin/earnings/commissions/`.
- Shared: `hooks/useSearchBox.js` (extracted from Transactions), `settled` status pill, admin query keys, `Percent` sidebar icon. `docs/FRONTEND-ADMIN.md`.

### Added (Part 15: disputes / "Report a problem")
- `features/disputes/*`, pages `ReportProblem`, `Disputes`, `DisputeDetail`, routes `/dashboard/disputes[/new|/:reference]`, sidebar item **My Reports**, dispute statuses in `StatusPill`, `docs/FRONTEND-DISPUTES.md`, tests.
- Changed: every "Report a problem" button now opens the dispute form (moved `reportProblemPath` from `features/bank` to `features/disputes`); notifications with `data.dispute_reference` link to the dispute.

### Added (Part 14: profile, settings, notifications, avatar upload)
- `features/account/`: `adapters.js` (every backend field guess), `useAccountData.js` (profile update, avatar upload, preferences, sessions, PIN, notification feed + mark-read), `ProfileBlocks.jsx`, `SettingsBlocks.jsx`.
- Profile is live: name/email/phone from `auth/me/`, edit name + phone (changed fields only, phone sent as +234...), "needs to be verified again" notice when the number changes, server field errors on the fields.
- Avatar: browser type/size checks (JPG/PNG, 2 MB), `media/sign/` -> straight to Cloudinary with progress -> `PATCH auth/me/ { avatar_public_id }`; optimistic preview with rollback; Retry re-saves without uploading twice. New `components/ui/Avatar.jsx` (photo or initials) used in the profile and the shell user menu.
- Settings: change password (strength meter, server error mapping), transaction PIN, notification switches, sign-in alerts and signed-in devices, each shown only when its endpoint exists (404/501 = hidden). Privacy has the real hide-balance switch (this device).
- Notifications are live: server-side type filter, cursor "Load more", 45s polling while visible, mark one / mark all read (optimistic, rolled back on failure), link-through to the transaction, and the sidebar badge stays in sync. Category switches appear only if the backend has them.
- New endpoints (all marked `(assumed)` in `lib/api/endpoints.js`): `auth/change-password/`, `auth/sessions/`, `auth/sessions/<id>/`, `auth/sessions/logout-others/`, `auth/preferences/`, `auth/pin/`.
- Tests (MSW): `features/account/adapters.test.js`, `pages/Profile.test.jsx`, `pages/Settings.test.jsx`, `pages/Notifications.test.jsx`. `docs/FRONTEND-ACCOUNT.md`.

### Changed / removed (Part 14)
- Removed the hardcoded profile, notification and device sample data, the fake "Premium User"/rating/"Last security check", language/theme/currency/default-account pickers, 2FA and analytics/offers toggles, Blocked Devices, Download/Export, and Deactivate/Delete account. None had a backend; nothing fakes success.
- `Toggle` gained a `disabled` prop. `DEFAULT_AVATAR` was removed (initials are shown when there is no photo).

### Added (Part 4: authentication and route protection)
- `context/AuthContext.jsx` (user, role, status, login, loginWithGoogle, register, logout, refreshUser): silent cookie refresh on load behind a splash, retry screen on network blips, multi-tab logout (BroadcastChannel), session-expired modal that keeps the current route in `?next=`.
- `routes/guards.jsx` (`ProtectedRoute`, `AdminRoute`, `RoleRoute`, `GuestRoute`), `routes/roles.js`, `pages/Forbidden.jsx` (403), `pages/RolePlaceholder.jsx` (Cashier/Admin until Parts 16/17).
- Pages: Login, Signup (+ strength meter, Nigerian phone normalisation, "Check your email" with resend cooldown), VerifyEmail, ForgotPassword, ResetPassword.
- Google sign-in via Google Identity Services (hidden without `VITE_GOOGLE_CLIENT_ID`).
- Helpers: `lib/safeNext.js` (open-redirect guard), `lib/phone.js`, `lib/password.js`, `lib/authErrors.js`, `lib/google.js`, `hooks/useCountdown.js`.
- DashboardLayout: user menu with Log out; name/role from the signed-in user.
- Tests (MSW): guards, silent refresh, logout, session expiry, login, signup, verify/forgot/reset, Google. `docs/AUTH-TESTING.md`.

### Changed (Part 4)
- Removed the fake login/register stubs (`lib/api/legacy.js`) and the non-functional Microsoft button; removed the hardcoded demo user. "Remember me" hidden (no backend support).
- Fixed 3 pre-existing lint errors (unused vars) and refreshed `package-lock.json` (it was out of sync with `package.json`).

### Changed
- `naira()` takes kobo; `nairaWhole()` shim for sample-data pages. `StatusPill` moved to `components/ui` (re-exported). `main.jsx` adds QueryClientProvider and ToastProvider.
- `src/lib/api.js` is now a barrel; stubs removed. Unconnected actions reject with a clear error instead of faking success.
- `vite.config.js` now also holds the Vitest config.

### Added (Part 5: app shell, navigation, global UX and resilience)
- `components/dashboard/DashboardLayout.jsx` rebuilt: role-aware sidebar (`routes/nav.js`), mobile drawer with focus trap/Escape/focus return (mounted only while open), account menu with arrow-key navigation and KYC tier chip, live unread badge (60s poll, refetch on focus), sidebar KYC tier card, working header search (`?search=` on Transactions). Pages keep wrapping themselves in `<DashboardLayout>`; inside the shell route it is a pass-through.
- Layout routes: `routes/ShellLayout.jsx` (signed-in screens: sidebar/header/banners stay mounted, inline error boundary, lazy fallback) and `routes/PublicLayout.jsx` (landing/auth/cashier/404).
- Every page is lazy (`routes/lazyPages.js`); sidebar prefetches a route's chunk on hover/focus/touch (skipped on Save-Data/2G).
- `components/ErrorBoundary.jsx` (global + per-route; request/reference id; "new version available" on failed lazy chunks), `pages/NotFound.jsx` (404), `pages/ComingSoon.jsx` (Cards, Loans, Business tools: disabled, never fakes success).
- Banners (`components/shell/Banners.jsx`): offline, maintenance/provider-unavailable (503, tracked per endpoint, "Retry now"), TEST MODE (`wallet.is_mock`).
- API client: writes refused while `navigator.onLine === false` (`code: 'offline'`, `isUnknownOutcome: false`); every response feeds `lib/api/serviceStatus.js`.
- `RouteEffects` (document title per route + `usePageTitle()` override, focus moves to the page heading after navigation), `SkipLink`, `ToastProvider.announce()` (polite live region), `useOnlineStatus`, `useServiceUnavailable`, `useFocusTrap`.
- Tests: nav per role, drawer/menu keyboard behaviour, ErrorBoundary, offline, 503, TEST MODE, 404/403, Coming soon, title/focus/skip link, lazy fallback, API offline guard.

### Changed (Part 5)
- Removed from the shell: the fake "Upgrade to Premium" card (replaced by the real KYC tier card), the hardcoded `3` notification badges, the non-functional country button, and the `Loans` hash link (now `/dashboard/loans`, Coming soon).
- `/dashboard/cards` and `/dashboard/business` now render Coming-soon screens. `pages/CardsManagement.jsx` and `pages/BusinessTools.jsx` (sample data, fake "order card") were deleted.
- Unknown URLs now show a 404 page instead of the landing page.
- Test handlers: default MSW handlers for `wallet/`, `kyc/status/`, `notifications/` (the shell always requests them). The smoke test waits for the lazy Home chunk.

### Added (Part 6: live Dashboard)
- Dashboard now reads `wallet/`, `kyc/status/` and `transactions/` (recent 5 + 30-day overview) and the unread count: balance with show/hide and wallet number copy, frozen-wallet banner (quick actions disabled with an explanation), verification tier and limits card with next-tier requirements, recent transactions with status pills, charts only from real data (hidden when empty).
- `features/dashboard/` (adapters, query hooks, blocks), `lib/dates.js` (Lagos-time helpers), `docs/FRONTEND-DASHBOARD.md`.
- `/dashboard/kyc` Coming-soon route (replaced by Part 13).
- Tests: Dashboard integration (MSW), adapters, dates, chart.

### Changed (Part 6)
- `OverviewChart` takes integer kobo, scales to the data and has a table alternative for screen readers.
- Removed all hardcoded sample data, fake deltas and the decorative "Last 30 Days" dropdown from the Dashboard; the virtual-card promo is marked "Coming soon".
- Default MSW handlers now include `GET transactions/`.

### Added (Part 7: Fund Wallet)
- `pages/VirtualAccounts.jsx` rebuilt as **Fund Wallet**: live dedicated account (active / pending with backoff polling and a "taking longer" fallback / unavailable / error), copy with insecure-context fallback, Share details, limits from KYC, funding history with status filter, cursor pagination, distinct pending rows, near-real-time refresh and a "₦X received" toast.
- Merchant variant: lists all virtual accounts; "Create account" (idempotent) only when the backend allows it.
- `features/funding/` (adapters, hooks, blocks), `createFundingAccount` in `lib/api/wallet.js`, tests, `docs/FRONTEND-FUNDING.md`.

### Changed (Part 7)
- Sidebar label and page title "Virtual Accounts" -> "Fund Wallet" (route unchanged).
- Removed the fake account generator and all sample data from this page.

### Added (Part 8: Send Money, wallet-to-wallet)
- `pages/SendMoney.jsx` rebuilt: recipient lookup (debounced, masked name), live balance/limit checks, backend **quote + confirmation** (fee, rate, total, balance after, expiry countdown, "recipient receives the full amount"), idempotent submit, step-up PIN/OTP, receipt (copy/share/print), processing/failed/reversed/"Confirming" states with polling, Send again with a fresh key.
- Recents derived from real transfer history. Bank transfer and USSD shown as disabled "Soon".
- `features/send/` (adapters, hooks, blocks), `authorizeTransfer` API, print rules for `#receipt`, tests, `docs/FRONTEND-SEND.md`.

### Removed (Part 8)
- Hardcoded `CONTACTS`, `RECENT`, `BANKS`, the fake `sendMoney` success path and the fake "Transfer successful" screen.


### Added (Part 9: bank transfers / NIP)
- Bank Transfer method on Send Money: searchable bank list with recently used banks, 10-digit account number, `banks/resolve/` with a mandatory account-name confirmation, route-health notice (degraded warns, unavailable blocks), quote with separate fee lines, idempotent send, lifecycle stepper (Initiated -> Pending authorization -> Processing -> Successful/Failed), long-wait auto-reversal text + "Report a problem", printable receipt with masked account number and session ID, saved accounts (hidden if the backend has no endpoint).
- `features/bank/*`, `features/send/SendLayout.jsx` (shared header and method tabs), `lib/api/banks.js` quote/create/beneficiary calls, `docs/FRONTEND-BANK.md`, tests (`features/bank/adapters.test.js`, `pages/SendBank.test.jsx`).
- Changed: `amountIssue` moved to `features/send/adapters.js`; `Banner` exported from `SendBlocks.jsx`; Part 8 test updated (Bank is now enabled, USSD still disabled).

### Added (Part 10: transactions)
- `features/transactions/`: adapters (URL <-> filters <-> API params, row/detail normalisation), injection-safe CSV export, data hooks (infinite list with cursor pagination; detail with 3s/5s/10s polling), list and receipt components.
- `/dashboard/transactions` is live: server-side filters (type, all six statuses, Lagos date range, search) kept in the URL, Load more, loading/empty/error states, CSV export of the loaded rows.
- `/dashboard/transactions/:reference`: printable receipt with the backend's fee/VAT lines and total, electricity token (copyable), status timeline from events, reversal link, copy/share/print, Report a problem. `?reference=` redirects here (Fund Wallet links).
- Tests: adapters, CSV, list page, detail page. `docs/FRONTEND-TRANSACTIONS.md`.

### Removed (Part 10)
- All sample data on the Transactions page (stat tiles, weekly chart, fake pagination, decorative "Actions" buttons).

### Added (Part 11: airtime and data)
- `BuyAirtime.jsx` is live: networks, airtime bounds/presets and data plans come from `airtime/catalog/`; purchase via `airtime/purchase/` with the idempotent-submit hook; confirmation modal, polling, receipt, refund states; recents derived from real transaction history.
- `src/features/airtime/` (adapters, `useAirtimeData`, `AirtimeBlocks`), `docs/FRONTEND-AIRTIME.md`, adapter tests and `pages/BuyAirtime.test.jsx`.
- Removed: hardcoded networks/bundles/recents, the Smile network, the Education tab, the `buyAirtime` stub in `lib/api/legacy.js`.

### Added (Part 13: KYC and tier onboarding)
- `/dashboard/kyc` hub (current tier, limits, progress stepper, per-tier unlocks/requirements, under-review and rejected states) and steps `tier-1` (selfie via camera or upload), `tier-2` (BVN/NIN with consent, OTP, mismatch and attempt-limit states), `tier-3` (address + proof of address + government ID), `business` (merchant CAC/TIN/director), `next` (redirect to the needed step).
- Direct-to-Cloudinary uploads with the backend-signed payload (`lib/upload.js`), client-side type/size checks, progress, retry. BVN/NIN are never stored, logged or echoed and are cleared on unmount.
- "Verification" sidebar item. `features/kyc/*`, `docs/FRONTEND-KYC.md`, tests (`features/kyc/adapters.test.js`, `pages/Kyc.test.jsx`).

### Changed (Part 13)
- Removed the Verification Coming-soon screen. Fixed an unused import lint error in `FundWallet.test.jsx`.

### Added (Part 12a: Pay Bills foundation and electricity)
- `PayBills.jsx` is live: categories (`bills/categories/`) and providers (`bills/providers/`) come from the backend; categories it does not enable are hidden, enabled ones without a UI yet show "Coming soon".
- Shared bill flow (`features/bills/BillFlow.jsx`): validate (`bills/validate/`) -> quote -> confirm dialog with fee/VAT lines -> idempotent pay (`bills/pay/`) -> polling -> receipt, with confirming/processing/failed/reversed states and a provider-down notice with Retry.
- Electricity: DISCO, prepaid/postpaid, meter validation showing the customer name and address (fields lock after validation; "Change meter" forces revalidation), provider minimum, large copyable prepaid token in the receipt, polling for a late token.
- `features/bills/*` (adapters, `useBillsData`, `BillBlocks`, `BillFlow`), `quoteBill` + `bills.quote` endpoint (assumed, optional), `docs/FRONTEND-BILLS.md`, tests (`features/bills/adapters.test.js`, `pages/PayBills.test.jsx`).

### Removed (Part 12a)
- Hardcoded bill categories/providers/recent payments, the Card/Bank payment-method tiles, the "Setup Auto Pay" promo and the `payBill` stub in `lib/api/legacy.js`.

### Added (Part 12b: cable TV, other bill categories, saved beneficiaries)
- Cable TV on the shared bill flow: provider, smartcard/IUC validation (name + current plan + due date), bouquet list with backend prices, **Renew** vs **Upgrade / change plan**, quote/confirm/pay/receipt with the plan. The amount is the bouquet's price; there is no typed amount for cable.
- Betting, education PINs, government/Remita, water and internet reuse the flow with their own labels when the backend enables them. Enabled categories with no UI are hidden (no more "Coming soon" tab).
- Saved meter/smartcard numbers (`bills/beneficiaries/`, assumed): select (always re-validates), remove with confirmation, "Save for next time"; the panel is hidden if the backend has no such endpoint.
- "Report a problem" on processing bills immediately; receipts, confirm dialog, share text and recents are labelled per category.
- Tests: new cable, other-category and beneficiary cases in `pages/PayBills.test.jsx`; bouquet, current-plan, body and beneficiary cases in `features/bills/adapters.test.js`. Docs: `docs/FRONTEND-BILLS.md` (Part 2 section).

### Changed (Part 12b)
- `normalizeProviders(data, kind)`: prepaid/postpaid defaults apply to electricity only. `buildValidateBody`/`buildQuoteBody` send `meter_type` only when there is one. `normalizeValidation` also returns `currentPlan`, `dueDate`, `bouquets`.


### Added (Part 3: merchant dashboard and store management)
- Merchant dashboard at `/dashboard` for the `merchant` role: balance, received-today total, store count, live incoming-transfers feed (15s refresh, screen-reader announcement of new payments), dedicated account numbers with copy, business verification state (existing KYC business submission) beside the tier card, quick links.
- `/dashboard/stores`: list, add and edit stores with field validation, server error mapping, idempotent create (a timeout shows "Confirming…", never "failed") and an Active switch.
- `MerchantRoute` guard: non-merchants see a "merchant accounts only" notice inside the shell; cashiers go to `/cashier`; merchant queries only run for merchants.
- `features/merchant/*` (adapters, `useMerchantData`, `MerchantBlocks`, `StoreBlocks`, `MerchantDashboard`, `MerchantOnly`), `lib/api/merchant.js`, `EP.merchant.*` (paths assumed, see docs), `docs/FRONTEND-MERCHANT.md`, tests (`features/merchant/adapters.test.js`, `pages/MerchantDashboard.test.jsx`, `pages/Stores.test.jsx`, nav tests).

### Changed (Part 3)
- Sidebar: merchants get a live **Stores** entry in the Business section (Business Tools stays "Soon"). Default MSW handlers answer the optional merchant endpoints and `wallet/funding-account/` with 404.

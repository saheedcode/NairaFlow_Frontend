# NairaFlow frontend audit (Part 1)

Scope: everything under `src/` plus `package.json`, `vite.config.js`, `tailwind.config.js`, `index.html`, `README.md` as received.
Method: static read of the code. The app could not be run in the audit environment (no package install), so runtime and Lighthouse findings are not included.

## 1. Routes and pages

| Route | Page | Lines | Notes |
|---|---|---|---|
| `/` and `*` | `Home.jsx` | 204 | Marketing page. Unknown URLs render Home instead of a 404. |
| `/login` | `Login.jsx` | 144 | Calls stub `login()`, then `setTimeout` to `/dashboard`. |
| `/signup` | `Signup.jsx` | 182 | Calls stub `register()`, then `setTimeout` to `/dashboard`. |
| `/dashboard` | `Dashboard.jsx` | 171 | All sample data. |
| `/dashboard/transactions` | `Transactions.jsx` | 250 | Sample list, fake pagination (`TOTAL = 48`). |
| `/dashboard/send` | `SendMoney.jsx` | 339 | Hardcoded `BANKS`, `CONTACTS`, `RECENT`. Stub `sendMoney()`. |
| `/dashboard/bills` | `PayBills.jsx` | 285 | Hardcoded categories, providers, recents. Stub `payBill()`. |
| `/dashboard/airtime` | `BuyAirtime.jsx` | 298 | Hardcoded networks, bundles, recents. Stub `buyAirtime()`. |
| `/dashboard/virtual` | `VirtualAccounts.jsx` | 255 | Fake "create sub-account" using a random number. |
| `/dashboard/cards` | `CardsManagement.jsx` | 292 | Fake card order using random last4. No backend in scope. |
| `/dashboard/business` | `BusinessTools.jsx` | 126 | Static tool tiles. |
| `/dashboard/profile` | `Profile.jsx` | 245 | Hardcoded profile, local-only edit. |
| `/dashboard/notifications` | `Notifications.jsx` | 142 | Hardcoded list and prefs. |
| `/dashboard/settings` | `Settings.jsx` | 203 | Local-only toggles. Fake devices list. |
| `/dashboard/help` | `Help.jsx` | 140 | Static FAQ (fine as static content). |

Missing entirely: email verification, forgot/reset password, 403/404 pages, KYC, disputes, merchant, cashier, all `/admin` routes. No route is protected: every `/dashboard/*` page is reachable while logged out.

## 2. Pages using hardcoded sample data

All data-bearing pages: Dashboard, Transactions, SendMoney, PayBills, BuyAirtime, VirtualAccounts, CardsManagement, BusinessTools, Profile, Notifications, Settings. Home holds marketing constants (`STATS`, `SERVICES`), acceptable until copy is final. Help is static content.
Also hardcoded in `DashboardLayout.jsx`: `USER` (name, plan, avatar), `NAV` badge `3`, header bell label "3 unread". `USER` is imported by Dashboard, CardsManagement and Profile.

## 3. Stubs in `src/lib/api.js`

All seven exports are fake and use `delay()`: `login`, `register`, `sendMoney`, `payBill`, `buyAirtime`, `createVirtualAccount` (random account number), `orderCard` (random last4). They return the input as if it were a success. Replaced in Part 2 onward.

## 4. Decorative-only or non-functional UI

- `AuthBits.SocialButtons`: "Continue with Google" and Microsoft buttons have no handler (Part 4: Google real, Microsoft hidden).
- `DashboardLayout`: header search input does nothing; "Upgrade Now" button, country button and user chevron do nothing; the user link is not a menu; no logout anywhere.
- Sidebar "Loans" links to `/dashboard#loans`; no element with that id exists.
- "More options" / "Actions for ..." icon buttons on Transactions, VirtualAccounts, CardsManagement, BusinessTools have no handler.
- Settings: "Change Password", 2FA toggle, "Log out" on devices, notification prefs are local state only. Profile edit is local state only.
- Login/Signup show success and navigate after a timer regardless of server result.
- Notifications "mark read" works on local state only.
- Navbar (marketing) dropdown buttons without menus wired to real pages should be re-checked in Part 5.

## 5. Duplicated components and logic

- Copy-to-clipboard button implemented inline in VirtualAccounts (no fallback). Becomes shared `CopyButton` (Part 3).
- Modals duplicated in CardsManagement (`alertdialog`) and VirtualAccounts (create dialog), without focus trapping. Becomes shared `Modal`/`ConfirmDialog` (Part 3).
- Show/hide balance toggle repeated in Dashboard, Transactions and CardsManagement.
- `StatusPill` only supports "Successful" (green). Needs all six statuses (Part 3).
- Per-page form state machines (`idle|sending|done|error`) repeated in SendMoney, PayBills, BuyAirtime. Replaced by `useIdempotentSubmit`.
- Tabs: shared `Tabs` exists in `ui.jsx`, but BuyAirtime, PayBills, SendMoney build their own `role="tablist"` markup.
- `naira(n, digits)` in `ui.jsx` takes a number of naira and uses float formatting (`Number(n).toLocaleString`). Used in 14 places across 6 pages (BuyAirtime, CardsManagement, SendMoney, Transactions, PayBills, VirtualAccounts). Part 3 changes it to kobo and updates every caller.

## 6. Accessibility and responsive observations (static)

- `role="tablist"` containing `<Link>` children (BuyAirtime service tabs): links are not tabs, no arrow-key behavior.
- `PayBills` category `ul role="tablist"`: `li` children break the tablist/tab structure.
- Mobile drawer (`DashboardLayout`) has `aria-hidden` but no focus trap, no Escape key handling, no focus return; the backdrop is a clickable `div`.
- Modals in CardsManagement/VirtualAccounts: no focus trap or focus return.
- No skip-to-content link; focus is not moved to the page heading on navigation; `document.title` is static.
- Status is conveyed mostly by colour in places (amount sign/colour on Transactions) - needs text as well.
- No `aria-live` regions for async status changes.
- Responsive: layouts use Tailwind breakpoints and `min-w-0`; tables are card-style rows. 360px behaviour needs a real browser check in Part 20.
- Tailwind `field` component class styles the wrapper, not the input, so error text is not tied to inputs via `aria-describedby` in `Field` (check `AuthBits.Field`).

## 7. Tooling gaps found

- No lint, test, format scripts; no ESLint/Prettier/Vitest/MSW; no `.gitignore`, no `.env.example`.
- No data layer (TanStack Query), no router guards, no env handling, no error boundary, no code splitting (all pages imported eagerly in `App.jsx`).
- `vite.config.js` had no proxy, no chunking.
- `package-lock.json` pre-dates the new dependencies and must be regenerated with `npm install`.

## 8. Page to endpoint to Part map

Endpoint names are taken from the Parts prompt; confirm exact paths against Section A.

| Page | Endpoints | Part |
|---|---|---|
| `lib/api.js` | all domains | 2 |
| Money/idempotency/polling primitives | `transactions/<reference>/` | 3 |
| Login, Signup, verify, forgot/reset | `auth/login`, `auth/register`, `auth/refresh/`, `auth/logout/`, `auth/google/`, verification and reset endpoints | 4 |
| DashboardLayout, error/404/403, offline, TEST MODE | `wallet/` (`is_mock`), notifications | 5 |
| Dashboard | `wallet/`, `kyc/status/`, `transactions/?limit=5`, notifications | 6 |
| VirtualAccounts (to Fund Wallet) | `wallet/funding-account/`, `wallet/funding/` | 7 |
| SendMoney (wallet) | `recipients/resolve/`, `transfers/quote/`, transfers | 8 |
| SendMoney (bank) | `banks/`, `banks/resolve/`, `banks/health/` | 9 |
| Transactions | `transactions/`, `transactions/<reference>/` | 10 |
| BuyAirtime | `airtime/catalog/`, `airtime/purchase/` or `bills/pay/` | 11 |
| PayBills | `bills/categories/`, `bills/providers/`, `bills/validate/`, `bills/pay/` | 12 |
| (new) KYC | `kyc/status/`, `media/sign/`, KYC submit endpoints | 13 |
| Profile, Settings, Notifications | profile, `media/sign/`, notifications endpoints | 14 |
| (new) Disputes | `disputes/`, `disputes/<ref>/` | 15 |
| BusinessTools (to Merchant), Cashier | merchant, store, staff endpoints | 16 |
| CardsManagement | none in Phase 1: "Coming soon" | 5 |
| (new) Admin earnings | `admin/earnings/summary/`, commission history, rules | 17 |
| (new) Admin withdrawals/audit | `admin/beneficiaries/`, `admin/withdrawals/`, `admin/audit-logs/` | 18 |
| (new) Admin rules/KYC/disputes/AML/routes | `admin/rules/`, ops endpoints | 19 |
| Help, Home | none (static) | 20 (review) |

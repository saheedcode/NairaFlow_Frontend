# Fund Wallet (Part 7)

Route: `/dashboard/virtual` (kept so existing links work; the page and sidebar label are now **Fund Wallet**). Page file: `src/pages/VirtualAccounts.jsx`. Feature code: `src/features/funding/`.

| Block | Endpoint | Notes |
| --- | --- | --- |
| Account panel | `GET wallet/funding-account/` | States `active`, `pending`, `unavailable`, plus load error. |
| History | `GET wallet/funding/?status=&cursor=&limit=` | Cursor pagination, status filter (All/Pending/Successful/Failed). |
| Limits | `GET kyc/status/` (shared with the Dashboard) | Max balance, per-transaction, remaining today. |
| Create account (merchant) | `POST wallet/funding-account/` **(assumed)** | Shown only when the GET response has `can_create: true`. Idempotent submit. |

## Behaviour
- **Pending account:** polls with backoff (3s, 5s, 8s, 13s, 15s) for 90s, then shows "taking longer than usual" and a manual **Check again** (which restarts the 90s window). Polling pauses in hidden tabs.
- **History refresh:** every 12s while any visible row is pending and the tab is visible; otherwise on window focus and after money actions.
- **Credit toast:** when a row turns `successful` while the page is open, shows "₦X received" and refreshes wallet, transactions, KYC and notifications. The first load never toasts. In a filtered list only a row previously seen as pending can toast.
- **Copy:** `CopyButton` (Clipboard API, `execCommand` fallback for insecure contexts) plus a toast. **Share details** only renders when `navigator.share` exists.
- **Frozen wallet:** banner shown, account number withheld.
- **TEST MODE:** the panel says "Test account: no real money" when `wallet.is_mock`.
- **Row click:** links to `/dashboard/transactions?reference=<transaction reference>`. The detail view arrives in Part 10; until then the Transactions page ignores the query.

## Field mapping (all guesses live in `features/funding/adapters.js`)
Section A was not available, so these are tolerant guesses. Change them only in `adapters.js` / `lib/api/endpoints.js`:
- account: `status`, `account_number|number`, `bank_name|bank`, `account_name`, `label|name`, `reason|message`, `accounts[]` (merchant), `can_create|can_create_accounts`
- funding row: `reference`, `provider_reference`, `transaction_reference` (falls back to `reference`), `amount_kobo`, `status`, `created_at`
- list paging: `results` + `next_cursor` (or a `next` URL carrying `?cursor=`)

## Removed
The fake "create sub-account" generator, the sample balance/accounts/transactions, the "+12.5%" figure and the decorative benefits/CTA cards.

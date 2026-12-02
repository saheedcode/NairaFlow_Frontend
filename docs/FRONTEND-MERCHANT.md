# Merchant dashboard and store management (Part 3 of the remaining-work plan; was Part 16a)

Routes: `/dashboard` (rendered as the merchant dashboard when the signed-in role is `merchant`) and `/dashboard/stores`.
Pages: `src/pages/Dashboard.jsx`, `src/pages/Stores.jsx`. Feature code: `src/features/merchant/`.

| Block | Endpoint | Notes |
| --- | --- | --- |
| Balance | `GET wallet/` (shared with the shell) | Same tile as the customer dashboard. |
| Received today | `GET merchant/summary/` **(assumed)** | `today_total_kobo`, `today_count`. Shown exactly as the backend returns it; the client never adds payments up. Missing = a dash. |
| Incoming transfers | `GET merchant/incoming/?limit=10` **(assumed)** | Polls every 15s while the tab is visible, and on focus/Refresh. |
| Account numbers | `GET wallet/funding-account/` | The existing funding endpoint; merchants may have several accounts (`accounts[]`). |
| Business verification | `GET kyc/status/` | `submissions.business` through the existing `BusinessCard` (Not submitted / Under review / Approved / Rejected). The normal tier card sits beside it. |
| Stores | `GET/POST merchant/stores/`, `PATCH merchant/stores/<id>/` **(assumed)** | List, add, edit (including Active on/off). |

## Behaviour
- **Per-block states:** every block has its own loading skeleton, empty state and error with Retry, so one failing endpoint never blanks the page.
- **Endpoints the server does not have (404/501):** the block says it is "not available yet". Nothing is faked and the Add store button is hidden.
- **Confirmed badge:** an incoming transfer says **Confirmed** only when the backend's own status is successful/confirmed/completed/settled. Any other status is shown as that status; no status shows no badge.
- **New payments:** when a refresh brings a payment that was not in the previous list, a screen-reader announcement is made ("New payment: ₦7,000.00 from ...") and today's total and the balance are refetched from the backend. The first load announces nothing.
- **Create store:** idempotent submit (one `Idempotency-Key` per form intent, reused on retry, rotated after a final 4xx or when a field changes). A timeout or network error shows **Confirming…** (never "failed"), disables resubmission and refreshes the list; the store appears there if it went through.
- **Field validation:** name (2-80 characters), address, city and state required; phone optional but must be a valid Nigerian number and is sent as E.164. Errors clear as the merchant types. Server field errors (`name`, `address`, `city`, `state`, `phone`) land on the same inputs; anything else the server says goes in the form alert.
- **Edit store:** plain PATCH (saving twice is harmless). The Active switch sends `status: "active" | "inactive"`.
- **Role gating:** `MerchantRoute` (in `routes/guards.jsx`) shows a "merchant accounts only" notice inside the shell for any non-merchant who opens a merchant route (admins included); staff-only roles (cashier, ops, support, compliance) are redirected to their own home and anonymous visitors to log in. Merchant queries are also `enabled` only for the merchant role, so no merchant request is sent for anyone else. The backend still enforces everything and audits every change.
- **Frozen wallet:** the banner shows and the account numbers are withheld, like the Fund Wallet page.

## Field mapping (all guesses live in `features/merchant/adapters.js`; paths in `lib/api/endpoints.js`)
Section A was not available, so these are tolerant guesses. Change them only in those two files:
- summary: `today_total_kobo|today_received_kobo|total_today_kobo`, `today_count|today_transactions|today_payments`, `updated_at|as_of`
- incoming: `id`, `reference|transaction_reference`, `amount_kobo`, `sender_name|from_name|sender(.name)`, `store(.id/.name)|store_id|store_name`, `created_at|timestamp|received_at`, `status`
- store: `id|code|reference`, `name|store_name`, `address`, `city`, `state`, `phone|phone_number`, `status` (`inactive|deactivated|disabled`) or `is_active`, `created_at`
- create/edit body: `{ name, address, city, state, phone?, status? }` (status only when editing)

## Not in this part
Staff roles, Cashier mode, the Auditor view and merchant payouts are Part 4. Payout and settlement controls are deliberately absent here.

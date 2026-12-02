# Send Money: wallet-to-wallet (Part 8)

Route `/dashboard/send` (`src/pages/SendMoney.jsx`). Feature code: `src/features/send/`. Bank transfers are Part 9 (see `FRONTEND-BANK.md`); USSD has no backend (disabled, "Soon").

## Flow
1. **Recipient:** wallet number, phone or email. Debounced (500ms) `POST recipients/resolve/`; shows the backend's *masked* name + initials before the user can continue. Not found, self-transfer and rate-limit show the friendly message and block the next step.
2. **Amount + note:** `MoneyInput` (kobo-safe). Live advice against balance (`wallet/`) and KYC limits (`kyc/status/`) with a *Fund wallet* / *Upgrade your tier* link. The backend still enforces everything.
3. **Quote:** `POST transfers/quote/`. The confirmation dialog shows recipient, amount, fee and rate, TOTAL debit, balance after, a live expiry countdown and "Recipient receives the full amount". Confirm is disabled when the total exceeds the balance; an expired quote can only be refreshed. A quote missing any of amount/fee/total is rejected (never shows a half-known fee).
4. **Submit:** `POST transfers/` through `useIdempotentSubmit` (one `Idempotency-Key` per intent; double-click safe). `quote_expired` re-quotes, shows the new numbers with a notice and requires a fresh confirmation; nothing is auto-sent.
5. **Result** (status is always the backend's): receipt (successful), processing (polls `transactions/<ref>/`, "still processing, we'll notify you" after ~2 min, never shown as failed), failed (backend reason), reversed, pending_authorization (PIN/OTP dialog), and **Confirming your transaction** for timeouts/network errors (same key re-asked every 5s up to 8 times, plus a manual *Check again*; no *Send again* offered while unknown).
6. **Send again** resets everything and gets a fresh key. State lives in memory only, so browser Back cannot resubmit.

Receipt: copy reference, Share (when the browser supports it), Print (`#receipt` + the print rules in `index.css`).

## Recents
Derived from `transactions/?limit=30`: distinct outgoing wallet transfers whose counterparty has a name and a resolvable identifier. No saved-contacts UI (no backend for it).

## Guesses to confirm against Section A (all in `features/send/adapters.js` / `lib/api/endpoints.js`)
- resolve response: `masked_name|display_name|full_name|name`, `wallet_number`
- quote body `{ recipient, amount_kobo, note? }`; response `quote_id, amount_kobo, fee_kobo, total_kobo, fee_rate_bps|fee_percent, balance_after_kobo?, expires_at`
- transfer body `{ recipient, amount_kobo, note?, quote_id? }`; response `reference, status, amount_kobo, fee_kobo, total_kobo, recipient_name, created_at, failure_reason`
- `POST transfers/` and `POST transfers/<ref>/authorize/` `{ code }` are **(assumed)** paths.
- "Balance after" is the backend's `balance_after_kobo` when present, else integer subtraction for display only.

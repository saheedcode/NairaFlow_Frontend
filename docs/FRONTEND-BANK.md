# Bank beneficiaries and withdrawals

The backend contract is [`FRONTEND-API-ROUTES.md`](./FRONTEND-API-ROUTES.md). The customer flow is a bank payout, not a transfer between NairaFlow wallets.

## Customer flow

1. Load the bank directory from `GET bank/banks/`.
2. Create a beneficiary with `POST bank/beneficiaries/`, an `Idempotency-Key`, `bank_code` and a 10-digit `account_number`. The backend performs account resolution; the browser never calls a separate resolution route. The account field is cleared after the request and is not placed in query cache or browser storage.
3. A new beneficiary is normally `pending_review`. The beneficiary list is refreshed every 15 seconds while the page is visible and a pending record remains. Only `active` records may be selected for withdrawal.
4. Request a quote with `POST wallet/withdrawals/quote/` and show only the returned amount, fee and total. Quotes are not reservations.
5. Submit with `POST wallet/withdrawals/`, an `Idempotency-Key`, `beneficiary_id` and integer `amount_kobo`. A non-final status is presented as in progress and checked through the withdrawal detail route. A timeout is an unknown outcome; the page looks for a matching recent withdrawal and never reports a failure based only on the timeout.

Withdrawal history is cursor-paginated from `GET wallet/withdrawals/`. Detail and printable receipt data come from `GET wallet/withdrawals/{id}/` and `GET wallet/withdrawals/{id}/receipt/`. The receipt endpoint returns JSON, not a PDF.

## Admin earnings payouts

`GET admin/earnings/` provides the five summary amounts. Admin beneficiary provisioning and withdrawals use the `admin/earnings/beneficiaries/` and `admin/earnings/withdrawals/` endpoints and require the documented password step-up. These actions must show an unavailable state if step-up or dual-approval configuration is missing. Admin withdrawal lists are scoped to the current administrator; do not present them as a global approval queue.

## Not implemented

Do not call bank account resolve/health APIs, beneficiary deletion, generic transfers, or payment-provider webhooks from the browser. The compliance page can submit the documented review decision for a beneficiary ID, but there is no pending-review list endpoint yet.

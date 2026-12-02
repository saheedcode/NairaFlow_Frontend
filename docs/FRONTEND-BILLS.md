# Pay Bills: foundation, electricity, cable TV and other categories (Parts 12a + 12b, "Parts 1 and 2" of the remaining 10)

Page: `src/pages/PayBills.jsx` (route `/dashboard/bills`). Feature code: `src/features/bills/`.
Part 2 (12b) adds cable TV, the other categories and saved beneficiaries; see the section at the end.

## Flow (shared by every category)
1. **Categories** come from `GET bills/categories/`. Only categories the backend enables are listed (betting, Remita/government, education PINs appear only if supported). Airtime/data have their own page and are not tabs here. A category the backend enables but this build has no UI for (kind `other`, e.g. insurance) is hidden. There is no "Coming soon" tab any more.
2. **Provider** from `GET bills/providers/?category=<slug>`. A provider the backend marks down stays listed as "(unavailable)" and cannot be chosen. If every provider is down, a provider-down notice with Retry is shown.
3. **Electricity**: choose DISCO, Prepaid/Postpaid, enter the meter number, press **Verify meter number** (`POST bills/validate/`). The customer **name and address** are shown. The amount field stays disabled until this succeeds.
4. **Locked after validation**: provider, meter type and meter number become read-only. "Change meter" discards the validation and the amount, and the user must verify again. A validation answer without a customer name is rejected (we never let anyone pay an unidentified meter).
5. **Amount** with the provider minimum (validation limits win over provider limits), wallet-balance and tier checks (same `amountIssue` as the other money flows), "Fund wallet"/"Upgrade your tier" shortcuts.
6. **Review payment** -> `POST bills/quote/` -> confirmation dialog: customer, address, meter, amount, **fee and VAT lines, total, wallet balance, balance after**, quote countdown with "Refresh quote" on expiry.
7. **Confirm & pay** -> `useIdempotentSubmit` -> `POST bills/pay/` (Idempotency-Key header). One key per intent; same key on retry; network error/timeout shows "Confirming your payment" (never "failed") and re-asks with the same key.
8. **Result** is only ever the backend status, polled via `transactions/<reference>/`: Processing, Successful (receipt), Failed, Reversed (refund note), plus "still processing" after ~2 minutes. "Report a problem" appears on failure and when slow.

## Prepaid token
- Shown large and copyable (`Copy token`) at the top of the receipt and as a row in the printable receipt; the copied value is the exact backend string.
- If a payment is `successful` but the token is not in the response yet, the receipt says it is being fetched and keeps polling every 3 seconds (up to 12 checks), then points to Transactions. Postpaid payments never show a token block.
- The share text never contains the token or the full meter number.

## Endpoints (all in `lib/api/endpoints.js`)
| Use | Endpoint |
| --- | --- |
| Categories | `GET bills/categories/` |
| Providers | `GET bills/providers/?category=` |
| Validate | `POST bills/validate/` |
| Quote | `POST bills/quote/` **(assumed; not in the prompt's endpoint list)** |
| Pay | `POST bills/pay/` (Idempotency-Key) |
| Poll / recents | `GET transactions/<ref>/`, `GET transactions/?limit=30` (bill rows filtered client-side) |

## Assumed shapes (Section A was not available)
All guesses are isolated in `features/bills/adapters.js`:
- Categories: `[{ slug|code|id, name|label, description?, enabled? }]` (bare array or `{ categories | results }`).
- Providers: `[{ code, name, logo_url?, min_amount_kobo?, max_amount_kobo?, meter_types?: ['prepaid','postpaid'], status?|available?|enabled? }]`.
- Validate request: `{ category, provider, customer_id, meter_type }`. Response: `{ customer_name, address, min_amount_kobo?, max_amount_kobo?, outstanding_kobo?, validation_id? }`. `validation_id` is echoed on quote/pay when present.
- Quote request: validate fields + `amount_kobo` (+ `validation_id`). Response: `{ quote_id?, amount_kobo, total_kobo, fee_kobo?, vat_kobo?, fee_lines?, tax_lines?, expires_at? }`. A quote without a known amount and total is rejected, so a fee is never invented.
- Pay request: quote body + `quote_id`. Response/transaction: `reference`, `status`, `amount_kobo`, `fee_kobo`, `vat_kobo`, `total_kobo`, `provider_token`|`token`|`electricity_token`, `units`|`kwh`, `failure_reason`, `reversal_reference`.

## Decisions to know about
- **No quote endpoint?** If `bills/quote/` answers 404/501 the dialog still confirms the amount, says "Any service fee or VAT is confirmed on your receipt" and the receipt shows whatever the backend returned. Other quote errors (limits, provider down) keep the dialog closed and show the error.
- **Removed (no backend)**: the hardcoded categories/providers/recent payments, the Card and Bank-transfer payment-method tiles (only wallet payment exists), the fake "Payment successful" path, the "Setup Auto Pay" promo, the `payBill` stub in `lib/api/legacy.js`, and the "Trusted by Millions" / "Instant Processing" claims.
- Provider-down is detected from `provider_unavailable` or HTTP 502/503/504 and shows a notice with Retry, never "failed" and never a claim about the meter number.

## Manual test script
1. Open Pay Bills: tabs match `bills/categories/` (unsupported kinds hidden); no sample rows.
2. Electricity, Prepaid, short meter number (`123`): inline error, no request.
3. Valid meter: name and address appear, amount unlocks; the meter field is read-only. "Change meter" locks the amount again.
4. Amount below the provider minimum: blocked with the minimum shown.
5. Review: fee, VAT and total match the backend quote; balance after is correct.
6. Double-click Confirm & pay: one payment. Cut the network during Confirm: "Confirming your payment", then the original result, one debit only.
7. Success (prepaid): token large, Copy token works, receipt prints with the token.
8. Take the DISCO down on the backend: provider-down notice with Retry.
9. Provider failure after payment: Reversed state with the refund note.


---

# Part 2 (12b): cable TV, other categories, saved beneficiaries

## What changed
- **Cable TV** (`kind: cable`): provider (DStv, GOtv, StarTimes, whatever the backend lists) -> smartcard / IUC number -> **Verify smartcard** (`bills/validate/`, no `meter_type`) -> validated name, **current plan and due date** -> choose what to do:
  - **Renew current plan**: offered only when we can tell which listed bouquet is the customer's current one (by code, else by exact name). Shows the plan and its backend price. Nothing to type.
  - **Upgrade / change plan**: radio list of the bouquets with prices (the current one is tagged "Current"). Review stays disabled until one is chosen.
  - The amount is **always the chosen bouquet's backend price**; there is no amount field for cable.
- Quote and pay bodies add `bouquet_code` and `subscription_type` (`renew` | `change`) for cable only. Electricity bodies are unchanged.
- **Other categories** the backend enables reuse the shared flow with their own wording (`kindMeta` in `adapters.js`): betting (account ID), education PINs / government-Remita (reference), water and internet (account number). They use provider -> validate -> amount. Kinds with no UI (`other`) stay hidden.
- **Saved beneficiaries** (meter / smartcard / account): panel above the provider field, **hidden entirely if the backend answers 404/501**. Selecting an entry fills provider, meter type and number and then **validates again** (validation can never be skipped). Remove asks for confirmation first. A "Save for next time" button appears on the verified-customer card. An entry whose provider is down or no longer listed is disabled.
- Receipts, the confirm dialog and share text use the category's own label ("Smartcard / IUC number", ...) and show the plan for cable ("DStv Compact (renewal)"). Cable receipts never show token wording.
- **Report a problem** is now shown on a processing payment straight away (it used to appear only once the payment was "slow"), as well as on failed ones.
- Recents list any bill kind (Cable TV, Betting, ...).

## Assumed shapes (Section A not available), all in `features/bills/adapters.js`
- **Bouquets** (no endpoint was invented): read from `bouquets` | `plans` | `packages` on the validate response, else on the provider object. Each: `{ code | bouquet_code | plan_code | id, name | label, price_kobo | amount_kobo, validity?, description? }`. Entries without a code, name and positive price are dropped. If neither source has bouquets, cable shows "No plans are available for this provider right now" with Retry (refetches providers) and nothing can be paid.
- **Current plan** on the validate response: `current_plan` | `current_bouquet` | `current_package` (a string, or `{ code, name }`), optional `current_plan_code`, `due_date` | `next_renewal_date`.
- **Subscription type** sent as `subscription_type: "renew" | "change"` with `bouquet_code`. Receipt/transaction may return `bouquet_name` | `plan_name` | `package_name` and `subscription_type`.
- **Beneficiaries** (assumed endpoints, `lib/api/endpoints.js`): `GET bills/beneficiaries/?category=<slug>`, `POST bills/beneficiaries/` `{ category, provider, customer_id, meter_type?, customer_name }`, `DELETE bills/beneficiaries/<id>/`. Entry: `{ id, label?, customer_id | meter_number | smartcard_number | account_number, provider, provider_name?, customer_name?, meter_type?, category? }`.

## Manual test script (Part 2)
1. Cable TV tab: provider list matches the backend; no Prepaid/Postpaid buttons; "Verify the smartcard number to see the plans" until verified.
2. Verify a smartcard: name, current plan and due date appear; fields lock; "Change smartcard" resets.
3. Renew: price = backend price; Review -> dialog shows "Renewing plan", fee/total from the quote; pay; receipt shows the plan.
4. Upgrade: pick a bouquet; Review is disabled until you do; dialog shows "New plan"; the quote body has `bouquet_code` and `subscription_type: change`.
5. Wallet below the plan price: shortfall message with Fund wallet, no quote request.
6. Provider with no bouquets: clear message, Retry, no payment possible.
7. Failed or processing payment: "Report a problem" link opens a dispute for that reference.
8. Saved numbers (if the backend supports them): save one, select it (it validates again), remove it (confirmation first). With the endpoint missing, the panel and the save button do not appear.
9. Enable betting on the backend: tab appears, "Verify account", then amount. Enable a category with no UI: it does not appear.

# Airtime and data (Part 11)

Page: `src/pages/BuyAirtime.jsx` (route `/dashboard/airtime`). Feature code: `src/features/airtime/`.

## Flow
1. Choose Airtime or Data, then a network (from the catalog).
2. Enter a Nigerian phone number (any of `0803...`, `803...`, `+234803...`; sent to the backend as `+234...`). "My number" and recent numbers are one-tap shortcuts. The network is *suggested* from the prefix, never switched automatically (numbers can be ported).
3. Airtime: amount with catalog min/max and preset chips. Data: pick a plan from the right-hand list (search + size filter).
4. "Review purchase" opens the confirmation modal (network, phone, plan or amount, total, wallet balance, balance after, shortfall check).
5. "Confirm & pay" submits through `useIdempotentSubmit`. One key per intent; retried with the same key on timeout/network error ("Confirming your purchase"), so nothing is delivered twice.
6. The result view shows only the backend status, polled via `transactions/<reference>/`: Processing, Successful (receipt), Failed, Reversed (refund note). "Report a problem" appears on failure and when polling is slow.

## Endpoints (all in `lib/api/endpoints.js`)
| Use | Endpoint |
| --- | --- |
| Catalog | `GET airtime/catalog/` |
| Purchase | `POST airtime/purchase/` (Idempotency-Key header) |
| Poll / recents | `GET transactions/<ref>/`, `GET transactions/?limit=30` (airtime/data rows filtered client-side) |

## Assumed shapes (Section A was not available)
All guesses are isolated in `features/airtime/adapters.js`:
- Catalog: `{ networks: [{ code, name, logo_url?, airtime: { min_kobo, max_kobo, presets_kobo }, data_plans: [{ code, label, validity, price_kobo }] }] }`. Plans may also be top-level (`data_plans`, each with `network`). Plans without a known price are dropped.
- Purchase body: `{ type: 'airtime'|'data', network, phone: '+234...', amount_kobo, plan_code? }`. Data sends the catalog price so the backend can reject a stale plan.
- Purchase/transaction response: `reference`, `status`, `amount_kobo`, optional `fee_kobo`, `total_kobo`, `failure_reason`, `reversal_reference` / `refunded`.

## Decisions to know about
- There is no airtime quote endpoint in the contract, so the confirmation shows the **catalog price** as the total. The receipt shows a fee/total only if the backend returned them.
- "Refunded" is only claimed when the backend says so (`status: reversed`, `refunded: true`, or a reversal reference). A plain `failed` says the wallet is reversed automatically and links to Transactions and Report a problem.
- Hidden because the backend has no support: Smile network, Education tab, scheduled/auto top-up, combo bundles (unless the catalog lists them as data plans).

## Manual test script
1. Open Airtime & Data: networks and plans match the backend catalog; no sample rows.
2. Enter `08031234567` with the Airtel network selected: "looks like MTN" hint appears, network does not change.
3. Airtime ₦500: confirm shows total ₦500.00 and balance after. Pay: receipt with reference.
4. Data: select a plan, pay: body has `plan_code`.
5. Wallet below the price: Review is blocked with a "Fund wallet" link.
6. Cut the network during Confirm: "Confirming your purchase", then the original result, one debit only.
7. Provider failure: Reversed state with the refund note; Transactions shows the reversal.

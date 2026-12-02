# Admin: platform earnings, commission history, commission settings (Part 17)

Routes (all behind `AdminRoute`, inside the signed-in shell; the backend is the real authority):

| Path | Page | Data |
|---|---|---|
| `/admin` | Admin home (cards from the admin nav; later-part screens disabled "Soon") | none |
| `/admin/earnings` | Platform earnings | `admin/earnings/summary/`, chart series |
| `/admin/commissions` | Commission history | commission list |
| `/admin/commission-settings` | Commission rate editor + change history | `admin/rules/`, `admin/audit-logs/` |
| `/admin/*` (anything else) | "Coming soon" placeholder (Parts 18/19) | none |

Code: `src/features/admin/` (`adapters.js` = every field guess, `useAdminData.js` = queries/mutation, `*Blocks.jsx` = UI, `csv.js`),
pages in `src/pages/Admin*.jsx`, paths in `src/lib/api/endpoints.js`, calls in `src/lib/api/admin.js`.

## Endpoints (Section A was not available; assumed ones are marked in `endpoints.js`)

| Endpoint | Status | Used for |
|---|---|---|
| `GET admin/earnings/summary/` | named in the Parts prompt | six tiles + by-source |
| `GET admin/earnings/series/?granularity=daily\|monthly&from&to` | **assumed** | chart. A 404/501 hides the chart |
| `GET admin/earnings/commissions/` (filters + `cursor`, `limit`) | **assumed** | commission history |
| `GET admin/rules/` | exists in `api/admin.js` | find the commission-rate rule |
| `PATCH admin/rules/<key>/ { value, reason }` | exists in `api/admin.js` | change the rate |
| `GET admin/audit-logs/?object=<rule key>&limit=20` | path named in prompt, params **assumed** | rate-change history. 404/501 = "not available yet" |

If Section A differs, edit `endpoints.js` (paths) and `features/admin/adapters.js` (field names). Nothing else reads raw fields.

### Field names the adapters accept
- **Summary:** `total_commission_kobo`, `available_kobo` (settled), `pending_kobo`, `withdrawn_kobo`, `today_kobo`, `this_month_kobo`, `by_source` (array of `{source, amount_kobo}` or an object), `updated_at`. A figure that is missing renders `—` (never 0, never summed from the others).
- **Series:** list of `{ date | month, amount_kobo }`.
- **Commission row:** `id`, `reference`, `sender`/`sender_name`, `recipient`/`recipient_name`, `transfer_amount_kobo`/`amount_kobo`, `rate_bps`, `commission_kobo`, `total_debit_kobo`, `status`, `settlement_status` (`pending`/`settled`), `created_at`, `settled_at`.
- **Rate rule:** key `commission_rate_bps` (fallback: any key containing `commission` and `bps`), `value` = integer basis points, optional `min`/`max` (the allowed range; otherwise 0%-100% is used as a sanity bound only), `updated_at`, `updated_by`.
- **Audit entry:** `actor`, `created_at`, `reason`, `before`/`after` (number or `{ value }`).

## Behaviour worth knowing
- **Money:** integer kobo, shown with `formatNaira`. The client never adds, splits or recomputes earnings, fees or commission (there is deliberately no "example fee" calculator on the settings page). Rates are integer basis points parsed with string maths (`parsePercentToBps`: `"7.5"` -> 750, max 2 decimals).
- **Commission history:** filters (date range in Lagos time, status, settlement, reference, sender, recipient) live in the URL, so a view can be shared and survives refresh; cursor "Load more" with a per-page error that never hides loaded rows; row detail dialog; CSV of the loaded rows via the injection-safe `csvCell` (`= + - @` become plain text).
- **Commission settings:** required reason (>= 5 chars), range check, "same as today" rejected, then a confirm dialog showing `old -> new` and the reason. Only **Confirm** sends the PATCH; a double click sends one request. Backend field errors (`value`, `reason`) land on the fields. After success the rule and history are refetched, so the screen shows what the backend stored.
- **403:** any 403 from an admin endpoint shows "You're not authorised to view this" (no Retry). Other errors show Retry plus the request id.
- Admin queries only run for a signed-in `admin`; the admin nav is only built for that role.

## Manual test script (with the backend running)
1. Sign in as an admin. `/admin/earnings`: tiles match the backend's summary; switch Daily/Monthly; Refresh updates "Last updated".
2. `/admin/commissions`: make a P2P transfer as a customer, then confirm a row appears with the backend's commission. Try each filter, reload (filters persist), "Load more", open a row, Export CSV (names starting with `=` must open as text in Excel).
3. `/admin/commission-settings`: enter a rate outside the allowed range (blocked), the same rate (blocked), a valid rate without a reason (blocked), then a valid change. Confirm the dialog shows old -> new, and the history shows the change with your reason.
4. Sign in as a non-admin: `/admin/*` shows the 403 page.

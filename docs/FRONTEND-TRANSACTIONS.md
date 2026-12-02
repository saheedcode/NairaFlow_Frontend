# Transactions list, details dialog, export (list: Part 18, details and export review: Part 19)

Code: `src/features/transactions/` (`adapters.js`, `csv.js`, `useTransactionsData.js`, `TransactionsBlocks.jsx`, `TransactionPanel.jsx`), page `src/pages/Transactions.jsx`.

## Routes
| Route | What |
|---|---|
| `/dashboard/transactions` | Filterable, page-numbered list built on `GET wallet/transactions/` (Part 18). Clicking a row opens the details dialog (Part 19). |

There is **no** `/dashboard/transactions/:reference` page: the backend has no transaction detail endpoint. The old page, its route and `DetailBlocks.jsx` were deleted in Part 19.

## List (Part 18)
Only `GET wallet/transactions/` is used. Response: `{ count, next, previous, results }`; row: `{ id, reference, type, direction, amount_kobo, amount_naira, balance_after_kobo, balance_after_naira, description, status, created_at }`.

- **Filters live in the URL:** `?direction=&type=&status=&date_from=&date_to=&page=&page_size=`. They are sent to the API under the same names. Unknown or malformed values are ignored (direction `in|out`; status `successful|reversed`; `type` any short token `A-Za-z0-9_.-`; dates real `YYYY-MM-DD` days; page a whole number from 1; page size 20, 50 or 100). Params from the old page (`search`, `from`, `to`, `reference`, `cursor`) are ignored and removed the next time the URL is written.
- **Type options** are built from the `type` values seen in loaded rows (kept while the page stays open, so picking one type does not hide the others) plus the type in the URL, with "All types" first. There is no hardcoded type list because the contract does not document the values. Labels come from `typeLabel` (unknown values are prettified). A deep link to `?type=x` shows only "All types" and "x" until other types have been seen.
- **Status** offers All, Successful, Reversed only.
- **Dates:** plain day keys (`date_from=2026-11-01`). Quick ranges (Today, Last 7 days, Last 30 days, All time) use the Lagos calendar. **From must be on or before To** (the same day is fine). An invalid range is NOT swapped: both dates stay in the URL, the inputs get `aria-invalid` and a message, the query is switched off (no request), and the results card says "Check the date range". Fixing a date fetches again.
- **Pagination:** page number (`page`, `page_size`), `Previous` / `Next` with "Page 2 of 5" and "Showing 21-40 of 87 transactions", plus a Rows per page picker. Changing any filter or the page size goes back to page 1; page 1 and the default size (20) are left out of the URL. The shared `fetchPage` helper reads `page` out of `next` / `previous` and rejects links on another host. While the next page loads the current rows stay on screen (dimmed, paging disabled). A page past the end (DRF `404 Invalid page.`) shows "That page doesn't exist" with *Go to first page*.
- No text search, no cursor pagination, no in-flight polling (the only list statuses are `successful` and `reversed`).
- **Rows:** type icon, description (or a readable label for `type`), reference, date (Lagos), type, amount, balance after, status pill. Amounts carry a sign, colour **and** screen-reader text ("Credit," / "Debit,"). Only *successful* rows are signed and coloured; reversed amounts are neutral and struck through.
- Refreshes on window focus and after any money action (`invalidateAfterMoneyAction`).
- Loading skeleton, error with Retry (403 shows the calm "no access" state with no Retry), empty state with and without filters.

## Details dialog (Part 19)
- **No network call.** It is built from the row already fetched by the list (`TransactionPanel.jsx`). If a refetch returns a newer copy of the same row while the dialog is open, the newer copy is shown.
- Each list row is one `<button>` (`aria-haspopup="dialog"`, label "View details: <description>, <date>"). The dialog uses the shared `Modal`: focus trap, Escape and Close button, scroll lock, focus returns to the row.
- Fields (all from the row, none computed): transaction id, reference, date (Lagos time), type, direction (money in / out), amount (signed only when `successful`; a reversed amount is unsigned), balance after, description, status. A missing value shows a dash.
- Server text (description) is rendered as plain text.
- **Copy reference** (CopyButton). **Print / Save as PDF** calls `window.print()`.
- **Print layout:** the receipt is `<section id="receipt">`; `index.css` prints only that element. The dialog is opened with `<Modal printable>`, which adds `print-modal` / `print-modal-panel` classes so the print stylesheet flows the dialog onto the page (no fixed box, no scroll clipping). Buttons and notes are inside `.no-print` and outside `#receipt`.
- **Report a problem** is a disabled button with a visible note: disputes are not available yet (`FEATURES.disputes` is off).
- Not shown (not in the contract): fees, VAT lines, counterparty, provider reference, session id, token, status timeline, failure reason.

## CSV export
Client-side, **the rows on the current page** (the button reads "Export this page (N)"). Columns: Reference, Date (Lagos), Type, Description, Direction, Amount (NGN), Balance after (NGN), Status. UTF-8 with BOM. Amounts are unsigned decimal naira (integer maths, no floats) with a Direction column. **Formula injection:** any cell starting with `=`, `+`, `-`, `@`, tab or CR (after optional whitespace) is prefixed with `'`, and every cell is quoted. Part 19 review: the Description column is the backend `description` (blank when empty, not the screen's fallback label); injection tests cover tab, CR and whitespace-then-formula prefixes. It is not the statement export: the full authenticated CSV is `wallet/statement/?export=csv` (Part 20).

## Still guessed (dispute screens only; deleted in Part 37)
- `normalizeDetail` and `normalizeEvents` in `features/transactions/adapters.js` describe the old guessed detail endpoint. Only the switched-off dispute screens import them. `getTransaction` throws "not available". `detailPath()` now points at the list.

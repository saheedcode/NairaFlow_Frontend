# Disputes ("Report a problem"), Part 15

Routes (inside the signed-in shell): `/dashboard/disputes` (My reports, `?status=`), `/dashboard/disputes/new?transaction=<reference>` (report form), `/dashboard/disputes/:reference` (details). Sidebar: **My Reports** (Account section, customer and merchant).

## Files
- `src/features/disputes/adapters.js`: every backend field guess (dispute, reasons, SLA), statuses, validation, `reportProblemPath` / `disputeDetailPath`. One-file change if Section A differs.
- `src/features/disputes/useDisputesData.js`: `useDisputeList`, `useDisputeDetail`, `useReportedTransaction`, `useDisputesForTransaction`, `useReportDispute`, `useDisputeAttachment`.
- `src/features/disputes/DisputeBlocks.jsx`: form, attachment picker, outcome cards, rows, notice, summary, messages, expectations.
- `src/pages/ReportProblem.jsx`, `Disputes.jsx`, `DisputeDetail.jsx`: pages only compose the blocks.
- Reused: `StatusTimeline` (transactions), `useIdempotentSubmit`, `lib/upload.js`, `StatusPill` (now also knows the six dispute statuses, text + icon).

## Behaviour
- **Entry points**: every existing "Report a problem" button (transaction detail, airtime failed/slow, bank-transfer long wait) now goes through `reportProblemPath(reference)` to the form with the transaction prefilled. (This replaced the Part 9 placeholder that opened Help.)
- **No duplicates**: before the form is shown the page asks `GET disputes/?transaction=<ref>`. If a dispute that is not Refunded/Rejected exists, it shows that report ("You already reported this") and no form. A rejected/refunded one does not block a new report. Unknown statuses count as open.
- **Submit**: `POST disputes/ { transaction, reason, description, attachment_public_id? }` through `useIdempotentSubmit` (one key per report, reused on retry, rotated when a field changes). Double-clicks send once. A `Idempotent-Replay` is shown as "already received".
- **Timeout / network error** is "Confirming your report", never failed: the page polls `GET disputes/?transaction=<ref>` every 5s and shows the report when the backend has it; "Check again" resubmits with the same key.
- **Attachment** (optional JPG/PNG/PDF, 5 MB): checks -> `POST media/sign/ { purpose: 'dispute' }` -> direct to Cloudinary (private, progress) -> only the `public_id` is sent to the API. Attachments are never rendered back in the UI.
- **Errors**: field errors (`reason`, `description`, `attachment_public_id`) land under the right input and the typed text is kept; `duplicate_dispute` / `dispute_already_open` have a clear message.
- **List**: status tabs synced to `?status=`, cursor pagination ("Load more"), skeleton, empty (per filter), error with Retry.
- **Details**: plain-language notice per status, summary, support messages (only if the backend sends them), timeline built from backend events (oldest first, never invented), refund link (`refund_transaction.reference`) once Refunded. An open dispute refreshes every 30s while visible. Descriptions/messages are rendered as text only.
- **Expectations**: "failed transfers are reversed automatically" plus the resolution time only if the backend sends one (`sla_hours`); otherwise the text has no number.
- **Notifications**: a notification with `data.dispute_reference` opens the dispute; list/detail refetch on focus and every 30s while open.

## Assumed contract (change in `endpoints.js` / `adapters.js`)
- `GET disputes/?status=&transaction=&cursor=&limit=` -> `{ results, next_cursor | next, sla_hours? }`
- Dispute: `{ reference, status (logged|inquiry|verified|refunded|escalated|rejected), reason, description, transaction: { reference, amount_kobo } | transaction_reference, created_at, updated_at, refund_transaction: { reference } | refund_reference, resolution_note?, events|timeline: [{ status, created_at, message? }], messages?: [{ id, author_role|is_staff, body, created_at }], sla_hours? }`
- Reason codes: `debited_failed, stuck_processing, not_received, duplicate_charge, wrong_amount, wrong_recipient, unauthorized, other`.
- Duplicate error codes: `duplicate_dispute` or `dispute_already_open` (409).

## Manual test
1. Open a failed transaction -> Report a problem. The transaction is prefilled and "I was debited but the transaction failed" is suggested.
2. Submit empty (both errors show, nothing sent). Fill in and double-click Submit: one report, one `Idempotency-Key`.
3. Return to the same transaction -> Report a problem: "You already reported this".
4. Attach a PDF over 5 MB (error), then a valid screenshot (progress, "attached", Remove works).
5. Throttle the network to offline right after Submit: "Confirming your report", no error; go online: the report appears without a duplicate.
6. My reports: filter by status (URL updates), open one, check timeline order and, once Refunded, the refund link.

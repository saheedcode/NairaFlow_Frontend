# Backend gaps

Found while building the frontend. The full P0/P1/P2 table is added in Part 50.

| Item | Needed because | Status |
|---|---|---|
| CORS `Access-Control-Expose-Headers` must include `Content-Disposition` (plus `Retry-After`, `ETag`, `X-Request-ID`) | The web origin differs from the API origin, so without it the browser hides these headers: statement CSV downloads fall back to a generic file name and rate-limit waits are not shown | Open |
| Pagination `next` / `previous` links should use the public API host and scheme (`SECURE_PROXY_SSL_HEADER` behind Render) | The client only accepts links on the API host; it tolerates an http/https mismatch but not a different host | Open (verify) |
| `wallet_number` on `GET wallet/` and a funding account (`wallet/funding-account/`, `wallet/funding/`) (P0 3, 2) | The dashboard shows no wallet number and "Add money" is disabled (Soon) until these exist | Open |
| `type` values of `wallet/transactions/` are not documented | The Transactions type filter is built from values seen in loaded rows, and labels are guessed from the value text; a documented list would allow a complete dropdown | Open |
| A transaction detail route (`wallet/transactions/{id}/`) | Row detail is built from the fetched list row (Part 19); without a route a deep link to one transaction cannot work | Open |
| Admin payout configuration/status endpoint for step-up and the dual-approval threshold | Admin beneficiary provisioning and withdrawal actions fail closed until the server configuration exists | Open |
| Admin pending-approval queue scoped to a different administrator | The current admin withdrawal list returns only the caller's own requests, so a second administrator cannot discover pending approvals in the frontend | Open |
| Compliance pending-beneficiary queue | Compliance can submit a review for a known beneficiary ID, but cannot discover pending items through the current API | Open |

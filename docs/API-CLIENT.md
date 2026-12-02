# API client

Location: `src/lib/api/`. Endpoint paths are centralized in `src/lib/api/endpoints.js`; the documented contract is [`FRONTEND-API-ROUTES.md`](./FRONTEND-API-ROUTES.md).

```js
import { getWallet } from '../lib/api/wallet.js'
const wallet = await getWallet()
```

## Behaviour
- Base URL `<VITE_API_URL>/api/v1/` (VITE_API_URL is the origin only), JSON, Bearer auth, no cookies (`credentials` is never set), 15s timeout (60s for FormData), `X-Request-ID` on every call.
- Access AND refresh tokens live in memory only (`tokenStore`, `{ access, refresh }`), never in browser storage. A page reload ends the session.
- On 401: one shared `POST auth/refresh/` `{ refresh }` call (concurrent 401s share it), then the original request is retried once. The rotated pair replaces the old one atomically, so the next refresh sends the NEW refresh token. A request whose 401 arrives after another request already rotated the tokens just retries with the new access token.
- Refresh `400`/`401` (or a 2xx without both tokens) = definitive logout: session cleared and `sessionExpiredHandler({ next })` runs. No refresh token in memory = no session, and no network call. Network errors, timeouts, 5xx and 429 keep the session so the user can retry.
- `logout()` sends `{ refresh }` with the Bearer token to `POST auth/logout/` (never triggers a refresh) and always clears local state, even if the call fails.
- Errors are `ApiError { status, code, message, serverMessage, fields, extra, requestId, retryAfter, isUnknownOutcome }`. `message` is always safe to display; 5xx text is never shown.
- `network_error` / `timeout` on writes (and 502/504) set `isUnknownOutcome: true`: show "Confirming...", poll the transaction, never "Failed".
- GET retries: max 2 on network error / timeout / 502-504, exponential backoff. POSTs are never retried here.
- ETag: GET responses carrying an `ETag` are cached in memory and revalidated with `If-None-Match`. Needs `Access-Control-Expose-Headers: ETag, X-Request-ID, Retry-After, Idempotent-Replay, Content-Disposition` on the backend for cross-origin deployments.
- Money POSTs: pass `{ idempotencyKey, withMeta: true }`; `replayed` reflects the `Idempotent-Replay` header. The UI uses `useIdempotentSubmit` to retain one key per intent and treats network/timeout/502/504 as an unknown outcome.

## Pagination and downloads (`lib/api/pagination.js`, `download.js`, `hooks/usePaginatedQueries.js`)
- `fetchPage({ path, page, page_size, params })` for page-number lists (`wallet/transactions/`): returns `{ results, count, page, pageSize, totalPages, nextPage, previousPage, hasNext, hasPrevious }`. `page_size` is clamped to 1-100.
- `fetchCursor({ path, cursor, page_size, params })` for cursor lists (withdrawals): returns `{ results, nextCursor, previousCursor, hasNext, hasPrevious }`.
- The server's `next` / `previous` URLs are never fetched. Only the `page` / `cursor` value is read from them, and only when the link is on the API host (http/https mismatch tolerated for TLS proxies). Anything else throws `ApiError` code `invalid_response`.
- `usePageQuery` (keeps the previous page on screen while loading) and `useCursorList` (`useInfiniteQuery`, flat `items`, `fetchNextPage` for "Load more").
- `download(path, params, { fallbackName })` -> `{ blob, filename }`: authenticated, refresh-aware, `Accept: */*`, not retried, Blob returned exactly as received. Filename comes from `Content-Disposition` (sanitised); if the browser cannot read the header the fallback is used. `saveBlob(blob, filename)` triggers the browser download.

## Backend contract

- Login sends `{ email, password }`; registration sends `{ email, phone, full_name, password, password_confirm }`. Google sign-in sends `{ id_token }`.
- Login, registration, Google sign-in and refresh require both `access` and `refresh`; tokens remain in memory and refresh rotation replaces the pair.
- Password reset uses `POST auth/password-reset/` with `{ email }`; confirmation uses `POST auth/password-reset/confirm/` with `{ uid, token, password, password_confirm }`.
- The backend returns standard DRF field errors or `detail`; there is no common `{ error: ... }` envelope.
- Wallet, statement and withdrawal endpoints are listed in the contract document. Money values are integer kobo. Bank withdrawals are not wallet-to-wallet transfers.
- Successful response bodies are returned as supplied by the backend; the client does not assume a `data` envelope.

## Error parsing (Part 5)

The backend has no common error envelope, so `parseErrorBody` accepts DRF shapes only (`{detail}`, `{detail, code}`, `{field: [msgs]}`, `{non_field_errors}`, string arrays, nested field errors).

| ApiError property | Meaning |
|---|---|
| `status`, `code` | HTTP status; `code` from the body when present, else derived from the status (`validation_error`, `unauthorized`, `forbidden`, `not_found`, `conflict`, `rate_limited`, `server_error`) |
| `fields` | `field -> first message` (nested: `profile.phone`, `items.1.name`) |
| `serverMessage` | `detail` / first `non_field_errors` entry; plain text, max 300 chars; empty for HTML |
| `message` | Always user-safe; 5xx never includes server text |
| `retryAfter` | Seconds, from `Retry-After` or the DRF throttle sentence |
| `isUnknownOutcome` | Write with timeout / network error / 502 / 504. Show "Confirming..." and poll the GET; never "failed" |


## Feature flags and health (Part 6)

- `src/lib/features.js` is the only switch for unsupported features. Wrap a route element in `<FeatureGate feature="bills">` and it shows ComingSoon with no network calls. To enable a feature when the backend ships it, flip the flag, add the route to `endpoints.js` and `docs/contract-routes.json`, and rebuild adapters, MSW handlers and tests.
- `src/lib/api/health.js` probes `<origin>/healthz/` (process up) and `<origin>/readyz/` (dependencies ready). These are not under `/api/v1` and need no auth.
